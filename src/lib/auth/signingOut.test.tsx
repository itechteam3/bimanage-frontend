import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { tokenStore } from "@/lib/auth/tokenStore";
import { serverStatus } from "@/lib/api/serverStatus";
import { installFakeBackend, renderApp, type FakeBackend } from "@/test/fakeBackend";
import { installFakeSockets } from "@/test/fakeSocket";
import { adminSession } from "@/admin/lib/session";
import { signOutWithFeedback, signingOut } from "./signingOut";

// "Logging you out…": instant feedback on every sign-out button, one request
// only, and never stuck when the server is slow or failing.

let fb: FakeBackend;
let sockets: ReturnType<typeof installFakeSockets>;
const count = (key: string) => fb.calls.filter((c) => c.key === key).length;

beforeEach(() => {
  localStorage.clear();
  serverStatus.set("up");
  fb = installFakeBackend();
  sockets = installFakeSockets();
});
afterEach(() => {
  sockets.restore();
  vi.useRealTimers();
  tokenStore.clear();
  adminSession.clear();
  signingOut.end();
});

describe("in the app", () => {
  it("shows the overlay at once, ignores more clicks, then lands on sign in when the request finishes", async () => {
    tokenStore.set("tok");
    let finish!: () => void;
    fb.handlers["POST /auth/logout"] = () => new Promise((resolve) => (finish = () => resolve([200, { message: "Logged out" }])));
    const user = userEvent.setup();
    const router = renderApp("/dashboard");
    const [logOut] = await screen.findAllByRole("button", { name: /log out/i });
    await user.click(logOut!);
    const overlay = await screen.findByRole("alertdialog", { name: "Logging you out…" });
    expect(overlay).toHaveClass("motion-overlay");
    expect(tokenStore.get()).toBe("tok"); // still waiting on the server
    await user.click(logOut!).catch(() => undefined); // covered by the overlay; a second sign-out never starts
    expect(count("POST /auth/logout")).toBe(1);
    finish();
    await waitFor(() => expect(router.state.location.pathname).toBe("/login"));
    expect(screen.queryByRole("alertdialog", { name: "Logging you out…" })).toBeNull();
    expect(tokenStore.get()).toBeNull();
  });

  it("a failing sign-out request still clears this device and goes to sign in", async () => {
    tokenStore.set("tok");
    fb.handlers["POST /auth/logout"] = () => [500, { message: "Something went wrong" }];
    const user = userEvent.setup();
    const router = renderApp("/more");
    await user.click(await screen.findByRole("button", { name: "Log out" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/login"));
    expect(tokenStore.get()).toBeNull();
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });
});

describe("the wait limit", () => {
  it("a request that never answers is abandoned after the wait, and the session is cleared anyway", async () => {
    vi.useFakeTimers();
    const finish = vi.fn();
    const done = signOutWithFeedback(() => new Promise(() => undefined), finish, 5000);
    expect(signingOut.get()).toBe(true);
    await vi.advanceTimersByTimeAsync(4900);
    expect(finish).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    await done;
    expect(finish).toHaveBeenCalledTimes(1);
    expect(signingOut.get()).toBe(false);
  });

  it("a second call while one is running does nothing", async () => {
    const request = vi.fn(() => Promise.resolve());
    const finish = vi.fn();
    await Promise.all([signOutWithFeedback(request, finish), signOutWithFeedback(request, finish)]);
    expect(request).toHaveBeenCalledTimes(1);
    expect(finish).toHaveBeenCalledTimes(1);
  });
});

describe("admin area", () => {
  it("uses the same overlay and returns to the admin sign-in", async () => {
    adminSession.set("admin-token");
    fb.handlers["GET /admin/me"] = () => [200, { _id: "a1", name: "Ada", email: "ada@x.com", role: "support", roleLabel: "Support", isActive: true, twoFactorEnabled: true, lastLogin: null, can: ["stats.read"] }];
    fb.handlers["GET /admin/stats"] = () => [200, {}];
    let finish!: () => void;
    fb.handlers["POST /admin/logout"] = () => new Promise((resolve) => (finish = () => resolve([200, {}])));
    const user = userEvent.setup();
    const router = renderApp("/admin");
    const [signOut] = await screen.findAllByRole("button", { name: /sign out/i });
    await user.click(signOut!);
    expect(await screen.findByRole("alertdialog", { name: "Logging you out…" })).toBeInTheDocument();
    finish();
    await waitFor(() => expect(router.state.location.pathname).toBe("/admin/login"));
    expect(adminSession.get()).toBeNull();
  });
});
