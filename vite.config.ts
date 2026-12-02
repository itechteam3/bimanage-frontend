import { defineConfig, type Plugin } from "vite";
import type { OutputChunk } from "rollup";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath, URL } from "node:url";
// @ts-expect-error: plain JS module shared with vercel.json's check (scripts/check-csp.mjs).
import { cspFor, PERMISSIONS_POLICY } from "./csp.config.mjs";
import { DASHBOARD_PATHS, PUBLIC_PATHS, SESSION_KEY, SIGN_IN_PATHS } from "./src/lib/preloadPaths";

// Served at the domain root (Vercel). VITE_BASE_PATH overrides it if the app
// is ever hosted under a sub-path.
const base = process.env.VITE_BASE_PATH ?? "/";

// The public site address (share tags, canonical links, sitemap): ONE
// setting. index.html reads it as %VITE_PUBLIC_SITE_URL%; set it on Vercel
// to move domains. No trailing slash.
process.env.VITE_PUBLIC_SITE_URL = (process.env.VITE_PUBLIC_SITE_URL || "https://bimanage-frontend.vercel.app").replace(/\/+$/, "");

// Build id: the deployed commit on Vercel, else the build time. The app
// compares it with /version.json to offer a reload after a deploy.
const buildVersion = (process.env.VERCEL_GIT_COMMIT_SHA ?? "").slice(0, 12) || `b${Date.now().toString(36)}`;

const versionFile = (version: string): Plugin => ({
  name: "bimanage-version-file",
  apply: "build",
  generateBundle() {
    this.emitFile({ type: "asset", fileName: "version.json", source: JSON.stringify({ version }) });
  },
});

// Start-up preload (route-based code splitting): a tiny script next to
// index.html that asks for the files the opening address needs as soon as the
// stylesheet has arrived (so the loading screen still paints first): the
// shared start-up files (React, icons) on every page, plus the app frame when
// signed in, the dashboard on /dashboard, or the sign-in page on /login. The
// public landing page gets nothing extra. External file, not inline, for the
// CSP. Without it the browser still finds every file, just later.
const PAGE_CHUNKS = {
  workspace: "src/components/layout/WorkspaceLayout.tsx",
  dashboard: "src/pages/app/DashboardPage.tsx",
  signIn: "src/pages/auth/SignInPage.tsx",
} as const;

const routePreload = (): Plugin => ({
  name: "bimanage-route-preload",
  apply: "build",
  enforce: "post",
  generateBundle(_options, bundle) {
    const chunks = Object.values(bundle).filter((f): f is OutputChunk => f.type === "chunk");
    const byName = new Map(chunks.map((c) => [c.fileName, c]));
    const closure = (start: OutputChunk, skip = new Set<string>()) => {
      const seen = new Set<string>();
      const walk = (c: OutputChunk) => {
        if (seen.has(c.fileName) || skip.has(c.fileName)) return;
        seen.add(c.fileName);
        for (const i of c.imports) {
          const next = byName.get(i);
          if (next) walk(next);
        }
      };
      walk(start);
      return seen;
    };
    const entry = chunks.find((c) => c.isEntry);
    const html = bundle["index.html"];
    if (!entry || !html || html.type !== "asset") return;
    const loaded = closure(entry);
    const url = (set: Set<string>) => [...set].map((f) => base + f);
    const files: Record<string, string[]> = { start: url(loaded).filter((f) => f !== base + entry.fileName) };
    for (const [key, src] of Object.entries(PAGE_CHUNKS)) {
      const chunk = chunks.find((c) => c.moduleIds.some((id) => id.replace(/\\/g, "/").endsWith(src)));
      if (!chunk) this.error(`route preload: no chunk for ${src}`);
      files[key] = url(closure(chunk, loaded));
    }
    const source =
      `(function(){try{var p=location.pathname,t=localStorage.getItem(${JSON.stringify(SESSION_KEY)}),f=${JSON.stringify(files)},l=f.start;` +
      `if(t&&!${PUBLIC_PATHS}.test(p)){l=l.concat(f.workspace);if(${DASHBOARD_PATHS}.test(p))l=l.concat(f.dashboard)}else if(!t&&${SIGN_IN_PATHS}.test(p))l=l.concat(f.signIn);` +
      `var go=function(){l.forEach(function(h){var e=document.createElement("link");e.rel="modulepreload";e.crossOrigin="";e.href=h;document.head.appendChild(e)})},` +
      `s=document.querySelector('link[rel="stylesheet"]');if(s&&!s.sheet){s.addEventListener("load",go);s.addEventListener("error",go)}else go()}catch(e){}})();\n`;
    const ref = this.emitFile({ type: "asset", name: "route-preload.js", source });
    const tag = `<script async src="${base}${this.getFileName(ref)}"></script>`;
    html.source = String(html.source).replace(/(\s*)<script type="module"/, (_m, space: string) => `${space}${tag}${space}<script type="module"`);
  },
});

export default defineConfig(({ command }) => {
  const version = command === "build" ? buildVersion : "dev";
  return {
    base,
    plugins: [react(), tailwindcss(), versionFile(version), routePreload()],
    define: { __APP_VERSION__: JSON.stringify(version) },
    resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
    server: { port: 5173, strictPort: true },
    build: {
      // index.html lists no start-up files itself: route-preload.js asks for
      // them after the stylesheet (see above). Page chunks keep theirs.
      modulePreload: { resolveDependencies: (_file: string, deps: string[], ctx: { hostType: string }) => (ctx.hostType === "html" ? [] : deps) },
      rollupOptions: {
        output: {
          // React, React DOM and the router change rarely: one long-cached
          // chunk every page shares. Everything else follows the pages that
          // use it (each page is its own lazy chunk, see App.tsx). The icons
          // the app uses are one small chunk too (otherwise every icon shared
          // by two pages becomes its own half-kilobyte file).
          manualChunks(id) {
            if (/[\\/]node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom|@remix-run[\\/]router)[\\/]/.test(id)) return "react";
            if (/[\\/]node_modules[\\/]@tabler[\\/]icons-react[\\/]/.test(id)) return "icons";
          },
        },
      },
    },
    // `vite preview` (used by the layout check) serves the same
    // Content-Security-Policy as production, for the API this build talks to,
    // so every screen is checked under it.
    preview: {
      headers: {
        "Content-Security-Policy": cspFor({ apiUrl: process.env.VITE_API_BASE_URL || "http://localhost:5000/api", socketUrl: process.env.VITE_SOCKET_URL || undefined }),
        "Permissions-Policy": PERMISSIONS_POLICY,
      },
    },
  };
});
