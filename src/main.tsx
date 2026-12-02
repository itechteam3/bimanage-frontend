import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@/styles/index.css";
import { App } from "./App";
import { wakeServer } from "@/lib/api/client";
import { installPaystackReturnGuard } from "@/lib/store/api";
import { reloadForNewVersion } from "@/lib/reloadOnce";
import { applyCachedDisplay } from "@/lib/account/preferences";
import { startScrollActivity } from "@/lib/ui/scrollActivity";
import { preloadWhenIdle } from "@/lib/preload";

// A page file missing after a deploy: load the new version (once) instead of failing.
window.addEventListener("vite:preloadError", (event) => {
  if (reloadForNewVersion()) event.preventDefault();
});

// Larger text / reduced motion from the last visit, before the first paint.
applyCachedDisplay();

// Scrolling panels show a stronger scrollbar thumb while they move (styles/index.css).
startScrollActivity();

// Start waking a sleeping Render backend as early as possible.
void wakeServer();

// Error tracking, only when VITE_SENTRY_DSN is set (loaded after start-up).
void import("@/lib/monitoring/sentry").then((m) => m.initMonitoring());

// Back from Paystack never shows a stuck "Opening Paystack…" button.
installPaystackReturnGuard();

// Once the first page has loaded: fetch the likely next page (sign-in or dashboard).
preloadWhenIdle();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
