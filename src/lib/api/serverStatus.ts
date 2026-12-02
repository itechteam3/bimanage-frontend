import { useSyncExternalStore } from "react";

// Render's free plan sleeps the backend after ~15 idle minutes; the first
// request can take up to a minute. The UI shows a "waking the server"
// banner while status is "waking".
export type ServerStatus = "unknown" | "waking" | "up" | "unreachable";

let status: ServerStatus = "unknown";
const listeners = new Set<() => void>();

export const serverStatus = {
  get: () => status,
  set(next: ServerStatus) {
    if (next === status) return;
    status = next;
    listeners.forEach((l) => l());
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

export const useServerStatus = () =>
  useSyncExternalStore(serverStatus.subscribe, serverStatus.get, serverStatus.get);

/** The browser reports no connection at all (phone data off, Wi-Fi dropped). */
export const isBrowserOffline = () => typeof navigator !== "undefined" && navigator.onLine === false;

const subscribeOnline = (listener: () => void) => {
  window.addEventListener("online", listener);
  window.addEventListener("offline", listener);
  return () => {
    window.removeEventListener("online", listener);
    window.removeEventListener("offline", listener);
  };
};

/** True while the browser is offline; updates when the connection drops or comes back. */
export const useOffline = () => useSyncExternalStore(subscribeOnline, isBrowserOffline, () => false);
