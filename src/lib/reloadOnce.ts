import { reloader } from "@/components/feedback/VersionBanner";

// After a deploy, an open tab can ask for page files that no longer exist
// ("Failed to fetch dynamically imported module"). Reload once to pick up
// the new version, instead of showing an error. Never loops: at most one
// automatic reload a minute.

const KEY = "bimanage.reloadedForUpdateAt";

export const isStaleBuildError = (err: unknown) =>
  /dynamically imported module|Importing a module script failed|error loading dynamically imported|Failed to fetch dynamically|ChunkLoadError|Unable to preload CSS/i.test(
    String((err as { message?: string } | null)?.message ?? err ?? "")
  );

/** The browser knows it has no connection (a page file failing then isn't a new version). */
export const isOffline = () => typeof navigator !== "undefined" && navigator.onLine === false;

/**
 * Reload the page unless we already did in the last minute. Returns whether it reloaded.
 * Offline it never reloads: that would swap BiManage for the browser's own "no internet"
 * page. The caller shows a friendly offline message instead.
 */
export function reloadForNewVersion(now = Date.now()): boolean {
  if (isOffline()) return false;
  try {
    const last = Number(window.sessionStorage.getItem(KEY) || 0);
    if (now - last < 60_000) return false;
    window.sessionStorage.setItem(KEY, String(now));
  } catch {
    /* storage blocked: still reload once */
  }
  reloader.reload();
  return true;
}
