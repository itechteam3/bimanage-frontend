// Shared by lib/preload.ts (in the app) and vite.config.ts (the start-up
// preload script it writes next to index.html), so both agree on which
// addresses need the signed-in app frame.

/** Addresses that never need the signed-in app frame (public pages, storefronts, /admin). */
export const PUBLIC_PATHS =
  /^\/($|login|register|verify|forgot-password|reset-password|oauth|session-expired|account-clos|unsubscribe|invite|contact|international-sourcing|faq|terms|privacy|help|newsletter|home|reviews$|s\/|admin|ui-kit)/;

/** Where the dashboard is the page that opens. */
export const DASHBOARD_PATHS = /^\/(dashboard|start)\/?$/;

/** The sign-in form. */
export const SIGN_IN_PATHS = /^\/login\/?$/;

/** The session token's localStorage key (lib/auth/tokenStore.ts). */
export const SESSION_KEY = "bimanage.session";
