import { useSyncExternalStore } from "react";
import { Spinner } from "@/components/ui/Spinner";

// "Logging you out…": one overlay for every sign-out button (account menu,
// sidebar, phone More page, admin area). It appears the moment Log out is
// clicked, blocks further clicks, and stays until the caller has cleared the
// session and moved to the sign-in page. The server request gets at most
// SIGN_OUT_WAIT_MS; slow or failed, the local session is cleared anyway, so
// nobody is ever left stuck on a signed-in screen.

export const SIGN_OUT_WAIT_MS = 5000;

let active = false;
const listeners = new Set<() => void>();
const set = (v: boolean) => {
  active = v;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export const signingOut = { get: () => active, end: () => set(false) };

/**
 * Show the overlay, run the server sign-out (never longer than the wait, and
 * never throwing), then run `finish` (clear the session, go to sign in) and
 * hide the overlay. A second click while one is running does nothing.
 */
export async function signOutWithFeedback(request: () => Promise<unknown>, finish: () => void, waitMs = SIGN_OUT_WAIT_MS): Promise<void> {
  if (active) return;
  set(true);
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      request().catch(() => undefined),
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, waitMs);
      }),
    ]);
  } finally {
    clearTimeout(timer);
    try {
      finish();
    } finally {
      set(false);
    }
  }
}

export function SigningOutOverlay() {
  const on = useSyncExternalStore(subscribe, signingOut.get, signingOut.get);
  if (!on) return null;
  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="signing-out-label"
      aria-busy="true"
      className="motion-overlay fixed inset-0 z-[100] flex flex-col items-center justify-center gap-4 bg-gradient-brand-panel px-4 text-center text-ink-on-brand"
    >
      <Spinner className="size-10 motion-reduce:animate-none [.reduce-motion_&]:animate-none" />
      <p id="signing-out-label" role="status" className="text-body-lg font-semibold">
        Logging you out…
      </p>
    </div>
  );
}
