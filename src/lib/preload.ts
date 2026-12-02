import { lazy, type ComponentType } from "react";
import { tokenStore } from "@/lib/auth/tokenStore";
import { DASHBOARD_PATHS, PUBLIC_PATHS } from "@/lib/preloadPaths";
import { startBootstrap } from "@/lib/auth/bootstrap";

// Route-based code splitting: every page is its own chunk. This file holds the
// chunks people most often need next, so they can be fetched before they are
// opened, without making the public landing page wait for them.

/** The page chunks worth fetching early (App.tsx's lazy pages use the same loaders). */
export const chunks = {
  signIn: () => import("@/pages/auth/SignInPage"),
  workspace: () => import("@/components/layout/WorkspaceLayout"),
  dashboard: () => import("@/pages/app/DashboardPage"),
};

/** A lazy page from a named export. */
export const named = <M extends Record<string, unknown>>(load: () => Promise<M>, name: keyof M) =>
  lazy(() => load().then((m) => ({ default: m[name] as ComponentType<any> })));

// A failed early fetch is fine: the page tries again when it's opened (and a
// missing file after a deploy reloads once there, see lib/reloadOnce.ts).
const fetchEarly = (...loaders: Array<() => Promise<unknown>>) => {
  for (const load of loaders) load().catch(() => undefined);
};

const AUTH_FORMS = /^\/(login|register|verify|oauth)/;
const SHOPPERS = /^\/(s|admin)(\/|$)/;

const signedIn = () => !!tokenStore.get();
const off = () => import.meta.env.MODE === "test" || typeof window === "undefined";

/**
 * At start-up: a signed-in address (e.g. /dashboard opened directly) fetches
 * the app frame, its page and the start-up data (lib/auth/bootstrap.ts) all at
 * once, instead of one after the other. (index.html's route-preload script, see vite.config.ts, has
 * already asked for the same files; this also brings their styles.)
 */
export function preloadForStart(path = window.location.pathname) {
  if (off() || !signedIn() || PUBLIC_PATHS.test(path)) return;
  // The start-up data (GET /bootstrap), alongside the page files.
  startBootstrap(tokenStore.get()!, path);
  if (DASHBOARD_PATHS.test(path)) fetchEarly(chunks.workspace, chunks.dashboard);
  else fetchEarly(chunks.workspace);
}

/**
 * After the first page has fully loaded and the browser is idle: fetch the
 * likely next page. Signed out, the sign-in page (and from the sign-in or
 * register form, the dashboard); signed in, the dashboard. Skipped for
 * storefront shoppers, /admin and when the browser asks to save data.
 */
export function preloadWhenIdle() {
  if (off()) return;
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (conn?.saveData) return;
  const run = () => {
    const path = window.location.pathname;
    if (SHOPPERS.test(path)) return;
    if (signedIn()) fetchEarly(chunks.workspace, chunks.dashboard);
    else if (AUTH_FORMS.test(path)) fetchEarly(chunks.signIn, chunks.workspace, chunks.dashboard);
    else fetchEarly(chunks.signIn);
  };
  const idle = () =>
    "requestIdleCallback" in window ? window.requestIdleCallback(run, { timeout: 5_000 }) : setTimeout(run, 1_500);
  if (document.readyState === "complete") idle();
  else window.addEventListener("load", idle, { once: true });
}
