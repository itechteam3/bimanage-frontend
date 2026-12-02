// The admin session (Phase 16, decision A1): separate from the business
// sign-in. The session itself is an httpOnly cookie set by the API (security
// review M4, December 2026), so no script on the page can read it. All that's
// kept here is a "signed in" marker (not a secret) so the pages know whether
// to show /admin or the sign-in screen; the API's 401 ends it. Every storage
// access is guarded.

const KEY = "bimanage.admin.signedIn";
const MARKER = "signed-in";
// The old stored token (before the cookie): removed, never read.
try {
  window.localStorage.removeItem("bimanage.admin.session");
} catch {
  /* nothing stored */
}
let memory: string | null = null;
type Listener = (reason: "signed-out" | "ended") => void;
const listeners = new Set<Listener>();
// Anything that depends on the token itself (the live admin socket).
const changeListeners = new Set<() => void>();
const changed = () => changeListeners.forEach((l) => l());

export const adminSession = {
  key: KEY,
  /** "signed-in" while the admin is signed in, else null. Never the token. */
  get(): string | null {
    try {
      return window.localStorage.getItem(KEY) ?? memory;
    } catch {
      return memory;
    }
  },
  /** Mark the admin as signed in (the API has set the session cookie). */
  set() {
    memory = MARKER;
    try {
      window.localStorage.setItem(KEY, MARKER);
    } catch {
      /* memory only */
    }
    changed();
  },
  clear(reason: "signed-out" | "ended" = "signed-out") {
    memory = null;
    try {
      window.localStorage.removeItem(KEY);
    } catch {
      /* nothing stored */
    }
    listeners.forEach((l) => l(reason));
    changed();
  },
  onClear(l: Listener): () => void {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  },
  /** Called whenever the session starts or ends (here or in another tab). */
  subscribe(l: () => void): () => void {
    changeListeners.add(l);
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY) l();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      changeListeners.delete(l);
      window.removeEventListener("storage", onStorage);
    };
  },
};

// The short-lived step between password and two-step code (5 minutes, server side).
const STEP_KEY = "bimanage.admin.step";
export const adminStep = {
  get(): { token: string; kind: "2fa" | "enrol"; email: string } | null {
    try {
      const raw = window.sessionStorage.getItem(STEP_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },
  set(v: { token: string; kind: "2fa" | "enrol"; email: string }) {
    try {
      window.sessionStorage.setItem(STEP_KEY, JSON.stringify(v));
    } catch {
      /* the page keeps it in state too */
    }
  },
  clear() {
    try {
      window.sessionStorage.removeItem(STEP_KEY);
    } catch {
      /* nothing stored */
    }
  },
};
