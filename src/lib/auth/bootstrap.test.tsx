import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import { tokenStore } from "@/lib/auth/tokenStore";
import { serverStatus } from "@/lib/api/serverStatus";
import { EMPTY_DASHBOARD, ME, OWNER_WS, installFakeBackend, renderApp, testQueryClient, type FakeBackend } from "@/test/fakeBackend";
import { rangeDates } from "@/lib/workspace/channelDashboard";
import { openingChannel, resetBootstrap } from "./bootstrap";

// GET /bootstrap: opening the app signed in makes one start-up request, puts
// each piece in the query cache under its hook's key, and falls back to the
// individual calls when the server doesn't have it yet (404) or a piece failed.

const SUB = { plan: "standard", status: "active", features: {} };
const ONBOARDING = { userPath: "existing_business", isTrialUsed: true, isTrialActive: true, daysRemainingTrial: 14 };
const STEPS = { completedCount: 2, totalSteps: 7, isComplete: false, percentage: 29, steps: [] };
const SELLING = { channels: { retail: { status: "active", activatedAt: null, pausedAt: null }, wholesale: { status: "active", activatedAt: null, pausedAt: null }, mode: "both", chosen: true }, isOwner: true };
const PREFS = { startPage: "dashboard", reduceMotion: false, largerText: false };

function bootstrap(over: Record<string, unknown> = {}) {
  const { from, to } = rangeDates("30d");
  return {
    me: ME,
    workspace: OWNER_WS,
    subscription: SUB,
    onboarding: ONBOARDING,
    steps: STEPS,
    businessProfile: { businessName: "Dior Factory LTD." },
    preferences: PREFS,
    tours: { tours: {} },
    notificationsUnread: { unreadCount: 4 },
    messagesUnread: { unreadCount: 2 },
    sellingChannels: SELLING,
    dashboard: { ...EMPTY_DASHBOARD, channel: "all", range: { from, to } },
    ...over,
  };
}

let fb: FakeBackend;
beforeEach(() => {
  localStorage.clear();
  tokenStore.set("tok");
  serverStatus.set("up");
  resetBootstrap();
  // AuthProvider reads the opening address from the browser.
  window.history.replaceState(null, "", "/dashboard");
  fb = installFakeBackend();
  fb.handlers["GET /subscriptions/current"] = () => [200, SUB];
  fb.handlers["GET /selling-channels"] = () => [200, SELLING];
  fb.handlers["GET /profile/preferences"] = () => [200, PREFS];
  fb.handlers["GET /tours"] = () => [200, { tours: {} }];
});
afterEach(() => {
  vi.restoreAllMocks();
  tokenStore.clear();
  window.history.replaceState(null, "", "/");
});

const apiCalls = () => fb.calls.map((c) => c.key).filter((k) => k.startsWith("GET /") && k !== "GET /");
const dashboardShown = () => screen.findByRole("heading", { level: 1 }, { timeout: 5000 });

describe("one start-up request", () => {
  it("first load of /dashboard: one request, caches seeded, no refetches", async () => {
    let query = "";
    fb.handlers["GET /bootstrap"] = (_b, _h, url) => ((query = url.search), [200, bootstrap()]);
    renderApp("/dashboard", undefined, { staleTime: 60_000 });
    await dashboardShown();
    await waitFor(() => expect(screen.getAllByText(/Samuel/).length).toBeGreaterThan(0));
    // Let any hook that would refetch do so.
    await new Promise((r) => setTimeout(r, 300));

    expect(query).toBe("?channel=auto");
    expect(fb.calls.filter((c) => c.key === "GET /bootstrap")[0]!.headers.Authorization).toBe("Bearer tok");
    const individual = apiCalls().filter((k) => k !== "GET /bootstrap");
    for (const k of ["GET /auth/me", "GET /settings/my-role", "GET /subscriptions/current", "GET /onboarding/status", "GET /onboarding/steps", "GET /dashboard", "GET /selling-channels", "GET /notifications/unread-count", "GET /messages/unread-count", "GET /business-profile", "GET /profile/preferences", "GET /tours"]) {
      expect(individual, `${k} came from the bootstrap`).not.toContain(k);
    }
    expect(apiCalls().filter((k) => k === "GET /bootstrap")).toHaveLength(1);

    const qc = testQueryClient!;
    const { from, to } = rangeDates("30d");
    expect(qc.getQueryData(["subscription", "current"])).toEqual(SUB);
    expect(qc.getQueryData(["onboarding", "steps"])).toEqual(STEPS);
    expect(qc.getQueryData(["unread"])).toEqual({ notifications: 4, messages: 2 });
    expect(qc.getQueryData(["selling-channels"])).toEqual(SELLING);
    expect(qc.getQueryData(["account", "preferences"])).toEqual(PREFS);
    expect(qc.getQueryData(["tours"])).toEqual({});
    expect(qc.getQueryData(["dashboard", "channel", "all", from, to])).toMatchObject({ channel: "all", range: { from, to } });
  });

  it("an older server (404): loads the usual way, no second try", async () => {
    renderApp("/dashboard", undefined, { staleTime: 60_000 });
    await dashboardShown();
    await waitFor(() => expect(apiCalls()).toContain("GET /dashboard"));
    expect(apiCalls().filter((k) => k === "GET /bootstrap")).toHaveLength(1);
    expect(apiCalls()).toContain("GET /auth/me");
    expect(apiCalls()).toContain("GET /settings/my-role");
    expect(apiCalls()).toContain("GET /onboarding/steps");
  });

  it("a server error: loads the usual way", async () => {
    fb.handlers["GET /bootstrap"] = () => [500, { message: "boom" }];
    renderApp("/dashboard", undefined, { staleTime: 60_000 });
    await dashboardShown();
    await waitFor(() => expect(apiCalls()).toContain("GET /auth/me"));
    await waitFor(() => expect(apiCalls()).toContain("GET /dashboard"));
  });

  it("a hidden or failed piece is fetched by its own hook (and shows that hook's answer)", async () => {
    fb.handlers["GET /bootstrap"] = () => [
      200,
      bootstrap({
        workspace: { role: "staff", permissions: { viewDashboard: false }, businessId: "owner1" },
        dashboard: { error: { message: "You don't have permission to view the dashboard.", status: 403 } },
        steps: { error: { message: "We couldn't load this part right now.", status: 500 } },
      }),
    ];
    fb.handlers["GET /dashboard"] = () => [403, { message: "You don't have permission to view the dashboard." }];
    renderApp("/dashboard", undefined, { staleTime: 60_000 });
    await waitFor(() => expect(apiCalls()).toContain("GET /onboarding/steps"));
    const qc = testQueryClient!;
    const { from, to } = rangeDates("30d");
    expect(qc.getQueryData(["dashboard", "channel", "all", from, to])).toBeUndefined();
    expect(apiCalls()).not.toContain("GET /auth/me");
    expect(apiCalls()).not.toContain("GET /settings/my-role");
    expect(apiCalls()).not.toContain("GET /subscriptions/current");
  });

  it("a 401 signs out exactly like /auth/me's 401", async () => {
    fb.handlers["GET /bootstrap"] = () => [401, { message: "Session has expired. Please log in again." }];
    const router = renderApp("/dashboard");
    await waitFor(() => expect(router.state.location.pathname).not.toBe("/dashboard"));
    expect(tokenStore.get()).toBeNull();
    expect(apiCalls()).not.toContain("GET /auth/me");
    expect(apiCalls()).not.toContain("GET /dashboard");
  });

  it("another address leaves the dashboard out", async () => {
    window.history.replaceState(null, "", "/inventory");
    let query = "";
    fb.handlers["GET /bootstrap"] = (_b, _h, url) => ((query = url.search), [200, bootstrap({ dashboard: undefined })]);
    fb.handlers["GET /inventory/products"] = () => [200, []];
    renderApp("/inventory", undefined, { staleTime: 60_000 });
    await waitFor(() => expect(query).toBe("?channel=none"));
  });
});

describe("the dashboard view the page opens on", () => {
  const ch = (retail: string, wholesale: string) => ({ retail: { status: retail }, wholesale: { status: wholesale }, mode: "both", chosen: true }) as never;
  it("matches DashboardPage", () => {
    expect(openingChannel(ch("active", "active"))).toBe("all");
    expect(openingChannel(ch("active", "available"))).toBe("retail");
    expect(openingChannel(ch("available", "active"))).toBe("wholesale");
    expect(openingChannel(ch("available", "available"))).toBe("retail");
  });
});
