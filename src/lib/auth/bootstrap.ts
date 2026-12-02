import type { QueryClient } from "@tanstack/react-query";
import { ApiError, api } from "@/lib/api/client";
import { env } from "@/config/env";
import type { User, Workspace } from "./api";
import { rangeDates, type DashChannel } from "@/lib/workspace/channelDashboard";
import type { SellingChannels } from "@/lib/workspace/channels";

// GET /api/bootstrap (backend PR "perf/bootstrap"): the start-up data that
// opening the workspace needs, in one request instead of a dozen. Each key is
// exactly what its own endpoint returns, or { error } when that piece failed or
// isn't allowed (e.g. no viewDashboard permission). The pieces are put in the
// query cache under the same keys their hooks use, so those hooks don't fetch
// again (until their staleTime runs out). Anything missing or failed is simply
// left out, and its hook fetches it the usual way. Older servers answer 404:
// then everything loads the usual way.

export interface PieceError {
  error: { message: string; status?: number };
}
type Piece<T> = T | PieceError;

export interface Bootstrap {
  me?: Piece<User>;
  workspace?: Piece<Workspace>;
  subscription?: Piece<unknown>;
  onboarding?: Piece<unknown>;
  steps?: Piece<unknown>;
  businessProfile?: Piece<unknown>;
  preferences?: Piece<unknown>;
  tours?: Piece<{ tours?: Record<string, unknown> }>;
  notificationsUnread?: Piece<{ unreadCount?: number }>;
  messagesUnread?: Piece<{ unreadCount?: number }>;
  sellingChannels?: Piece<{ channels: SellingChannels; isOwner: boolean }>;
  dashboard?: Piece<{ channel?: string; range?: { from: string; to: string }; kpis?: unknown }>;
}

export const isPieceError = (v: unknown): v is PieceError =>
  !!v && typeof v === "object" && "error" in v && !!(v as PieceError).error && typeof (v as PieceError).error.message === "string";

/** A piece that arrived (not missing, not an error). */
export const pieceOf = <T>(v: Piece<T> | undefined): T | undefined => (v === undefined || v === null || isPieceError(v) ? undefined : v);

/** Start-up addresses that open on the dashboard ask for it too. */
const DASHBOARD_PATHS = /^\/(dashboard|start)\/?$/;
export const bootstrapQuery = (path: string) => ({ channel: DASHBOARD_PATHS.test(path) ? "auto" : "none" });

interface Early {
  t: string;
  p: Promise<{ status: number; body: unknown } | null>;
}
declare global {
  interface Window {
    /** Started by route-preload.js (vite.config.ts) before the app's code has loaded. */
    __bmBoot?: Early;
  }
}

let early: Early | null = null;

/**
 * Start the request as early as possible (from preloadForStart, at start-up).
 * route-preload.js has usually already started it, before the app's code
 * arrived; otherwise start it here. A plain fetch: what an error means (401,
 * account closing…) is decided by loadBootstrap, through the API client.
 */
export function startBootstrap(token: string, path = window.location.pathname) {
  if (early) return;
  const pre = window.__bmBoot;
  if (pre && pre.t === token) {
    early = pre;
  } else if (env.apiBaseUrl) {
    const qs = new URLSearchParams(bootstrapQuery(path)).toString();
    const p = fetch(`${env.apiBaseUrl}/bootstrap?${qs}`, { headers: { Accept: "application/json", Authorization: `Bearer ${token}` } })
      .then(async (r) => ({ status: r.status, body: r.ok ? await r.json() : null }))
      .catch(() => null);
    early = { t: token, p };
  }
  delete window.__bmBoot;
}

/** Test hook: forget a started request. */
export function resetBootstrap() {
  early = null;
}

/**
 * The bootstrap for this token, or null to load the usual way (older server
 * without the endpoint, or a server error). A 401/403/network failure throws
 * the same ApiError (and raises the same session-expired / closing signals)
 * as GET /auth/me would.
 */
export async function loadBootstrap(token: string, path = window.location.pathname): Promise<Bootstrap | null> {
  const started = early && early.t === token ? early : null;
  early = null;
  if (started) {
    const r = await started.p;
    if (r && r.status === 200 && r.body && typeof r.body === "object") return r.body as Bootstrap;
    if (r && r.status === 404) return null;
    // Anything else (expired session, closing account, waking server, no
    // connection): ask again through the API client so it's handled as usual.
  }
  try {
    return await api<Bootstrap>("/bootstrap", { token, query: bootstrapQuery(path) });
  } catch (err) {
    if (err instanceof ApiError && err.kind === "http" && err.status !== 401 && err.status !== 403) return null;
    throw err;
  }
}

/** The dashboard view DashboardPage opens on, from the selling channels. */
export function openingChannel(ch: SellingChannels): DashChannel {
  const both = ch.retail.status !== "available" && ch.wholesale.status !== "available";
  if (both) return "all";
  return ch.wholesale.status !== "available" && ch.retail.status === "available" ? "wholesale" : "retail";
}

const seed = (qc: QueryClient, key: readonly unknown[], data: unknown) => {
  if (data === undefined || qc.getQueryData(key) !== undefined) return;
  qc.setQueryData(key, data);
};

/** Put each piece that arrived in the query cache, under its hook's key. */
export function seedBootstrap(qc: QueryClient, boot: Bootstrap) {
  seed(qc, ["subscription", "current"], pieceOf(boot.subscription)); // workspace/subscription.tsx
  seed(qc, ["onboarding", "status"], pieceOf(boot.onboarding)); // workspace/api.ts keys.onboarding
  seed(qc, ["onboarding", "steps"], pieceOf(boot.steps)); // keys.steps
  seed(qc, ["business-profile"], pieceOf(boot.businessProfile)); // keys.profile
  seed(qc, ["account", "preferences"], pieceOf(boot.preferences)); // account/api.ts accountKeys.preferences
  const tours = pieceOf(boot.tours);
  if (tours) seed(qc, ["tours"], tours.tours ?? {}); // tours/api.ts
  const n = pieceOf(boot.notificationsUnread);
  const m = pieceOf(boot.messagesUnread);
  if (n && m) seed(qc, ["unread"], { notifications: n.unreadCount ?? 0, messages: m.unreadCount ?? 0 }); // keys.unread
  const selling = pieceOf(boot.sellingChannels);
  if (selling) seed(qc, ["selling-channels"], selling); // workspace/channels.ts channelKeys.all
  // The dashboard: only when it's the view and dates the page will ask for.
  const dash = pieceOf(boot.dashboard);
  if (selling && dash && dash.kpis && dash.range) {
    const channel = openingChannel(selling.channels);
    const { from, to } = rangeDates("30d");
    if (dash.channel === channel && dash.range.from === from && dash.range.to === to) seed(qc, ["dashboard", "channel", channel, from, to], dash);
  }
}
