import { signOutWithFeedback } from "./signingOut";
import { traceAuth } from "./trace";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { tokenStore } from "./tokenStore";
import { authApi, type User, type Workspace } from "./api";
import { loadBootstrap, pieceOf, seedBootstrap } from "./bootstrap";
import { apiEvents } from "@/lib/api/events";
import { ApiError } from "@/lib/api/client";

/** closing = the account is in its closure grace period (only restoring it works). */
export type AuthStatus = "loading" | "authenticated" | "anonymous" | "closing";

/**
 * Why the user was signed out, shown on the sign-in screen.
 * ended = signed out on purpose from another device (13.07); closed = the account was closed.
 */
export type SignOutReason = "expired" | "ended" | "suspended" | "signed-out" | "closed" | null;

const isClosingError = (err: unknown): err is ApiError => err instanceof ApiError && err.status === 403 && Boolean(err.data.accountClosing);
const purgeAtOf = (err: ApiError) => (typeof err.data.purgeAt === "string" ? err.data.purgeAt : null);

interface AuthContextValue {
  status: AuthStatus;
  user: User | null;
  workspace: Workspace | null;
  signOutReason: SignOutReason;
  /** While closing: when the account will be removed (ISO), if known. */
  purgeAt: string | null;
  /** Store a session token from login, email verification or Google, then load the user. */
  signIn: (token: string) => Promise<User>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
  /** Keep this device signed in with a fresh token (password change, "sign out of all other devices"). */
  renewToken: (token: string) => void;
  /** The account is closing: keep the token (it can restore) and show the closing screen. */
  enterClosing: (token: string | null, purgeAt: string | null) => void;
  /** Sign out on this device only (the server already ended the session). */
  endLocal: (reason: SignOutReason) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>(() => (tokenStore.get() ? "loading" : "anonymous"));
  const [user, setUser] = useState<User | null>(null);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [signOutReason, setSignOutReason] = useState<SignOutReason>(null);
  const [purgeAt, setPurgeAt] = useState<string | null>(null);
  // Cached server data belongs to one account: drop it whenever the account
  // changes, so nothing from a previous sign-in can show for the next person.
  const queryClient = useQueryClient();
  const userId = useRef<string | null>(null);

  const clear = useCallback((reason: SignOutReason) => {
    traceAuth("clear", reason);
    tokenStore.clear();
    userId.current = null;
    queryClient.clear();
    setUser(null);
    setWorkspace(null);
    setStatus("anonymous");
    setSignOutReason(reason);
    setPurgeAt(null);
  }, [queryClient]);

  const enterClosing = useCallback((token: string | null, when: string | null) => {
    if (token) tokenStore.set(token);
    setUser(null);
    setWorkspace(null);
    setStatus("closing");
    setSignOutReason(null);
    if (when) setPurgeAt(when);
  }, []);

  const renewToken = useCallback((token: string) => {
    tokenStore.set(token);
    apiEvents.emit("session-renewed", {});
  }, []);

  // startPath: opening the app (or signing in) at this address. One request
  // (GET /bootstrap) brings the user, workspace and the first page's data;
  // anything it lacks (older server, a failed piece) loads the usual way.
  const load = useCallback(async (token: string, startPath?: string) => {
    const boot = startPath ? await loadBootstrap(token, startPath) : null;
    const bootMe = pieceOf(boot?.me);
    const [me, ws] = bootMe
      ? [bootMe, pieceOf(boot?.workspace) ?? (await authApi.workspace(token).catch(() => null))]
      : await Promise.all([authApi.me(token), authApi.workspace(token).catch(() => null)]);
    if (userId.current !== me._id) {
      if (userId.current !== null) queryClient.clear();
      userId.current = me._id;
    }
    if (boot && bootMe) seedBootstrap(queryClient, boot);
    setUser(me);
    setWorkspace(ws);
    setStatus("authenticated");
    setSignOutReason(null);
    setPurgeAt(null);
    return me;
  }, [queryClient]);

  const signIn = useCallback(
    async (token: string) => {
      tokenStore.set(token);
      try {
        // Signing in usually opens the dashboard next.
        return await load(token, "/dashboard");
      } catch (err) {
        // A closing account keeps its token: it's needed to restore the account.
        if (isClosingError(err)) enterClosing(null, purgeAtOf(err));
        else clear(null);
        throw err;
      }
    },
    [load, clear, enterClosing]
  );

  // Shows "Logging you out…" at once; the server call (which blacklists the
  // token) gets a few seconds, then this device signs out regardless.
  const signOut = useCallback(
    () => signOutWithFeedback(() => authApi.logout(), () => clear("signed-out")),
    [clear]
  );

  const refresh = useCallback(async () => {
    const token = tokenStore.get();
    if (token) await load(token);
  }, [load]);

  // Restore a saved session on first load.
  useEffect(() => {
    const token = tokenStore.get();
    if (!token) return;
    load(token, window.location.pathname).catch((err) => {
      traceAuth("restore failed", err);
      // A network failure keeps the token (the server may be waking). A 401/403
      // was already handled by the session-expired/suspended/closing signal
      // (which set the reason shown); anything else signs out quietly.
      if (isClosingError(err)) enterClosing(null, purgeAtOf(err));
      else if (err instanceof ApiError && err.kind !== "http") setStatus("anonymous");
      else if (err instanceof ApiError && (err.status === 401 || err.status === 403)) setStatus("anonymous");
      else clear(null);
    });
  }, [load, clear, enterClosing]);

  // Global signals from the API client. Ignored when nobody is signed in
  // (an anonymous page calling a protected endpoint isn't an expiry).
  const statusRef = useRef(status);
  statusRef.current = status;
  useEffect(() => {
    const offExpired = apiEvents.on("session-expired", (d) => {
      if (statusRef.current !== "anonymous") clear(d.ended ? "ended" : "expired");
    });
    const offSuspended = apiEvents.on("suspended", () => clear("suspended"));
    const offClosing = apiEvents.on("account-closing", (d) => {
      if (tokenStore.get()) enterClosing(null, d.purgeAt);
    });
    return () => {
      offExpired();
      offSuspended();
      offClosing();
    };
  }, [clear, enterClosing]);

  // Keep tabs in step: signing out (or in as someone else) in one tab
  // applies to every open tab of the app.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== tokenStore.key && e.key !== null) return;
      const token = tokenStore.get();
      if (!token) {
        if (statusRef.current !== "anonymous") clear("signed-out");
      } else if (e.newValue && e.newValue !== e.oldValue) {
        load(token).catch((err) => (isClosingError(err) ? enterClosing(null, purgeAtOf(err)) : clear("expired")));
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [clear, load, enterClosing]);

  const value = useMemo(
    () => ({ status, user, workspace, signOutReason, purgeAt, signIn, signOut, refresh, renewToken, enterClosing, endLocal: clear }),
    [status, user, workspace, signOutReason, purgeAt, signIn, signOut, refresh, renewToken, enterClosing, clear]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
