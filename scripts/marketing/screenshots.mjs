// Product screenshots for the landing page, from the REAL app with SAMPLE data.
//
//   npm run build:layout            # the app, built against the local fixture API
//   npm run screenshots:marketing   # → src/assets/landing/screens/*.webp
//   node scripts/marketing/screenshots.mjs --only=dashboard,wallet
//
// Data: scripts/layout/mock-api.mjs + the invented "Adunni Fashion House"
// overlay (scripts/marketing/sample-business.mjs), with illustrated avatars
// (scripts/marketing/avatars/, from make-avatars.mjs) and our own shop logo
// (scripts/marketing/logo/). Never point this at a real account or real
// customer data. The landing page labels these "Sample data".
//
// Desktop: 1280 × 800 at 1.5x (light enough for the landing page), shown in BrowserFrame.
// Phone: iPhone 18 Pro Max — 2868 × 1320 px at 460 ppi, i.e. 440 × 956 pt at
// 3x (https://www.apple.com/iphone-18-pro/specs/, checked 16 Nov 2026). The
// landing page draws the phone, Dynamic Island and the 62 pt iOS status bar
// (src/pages/landing/IPhoneFrame.tsx), so the app is captured BELOW the status
// bar: 440 × 894 pt, captured at 2x (880 × 1788 px), with the 34 pt home-indicator
// safe area at the bottom. The colour at the top/bottom of each phone capture
// goes to phone-chrome.json so the status bar matches the app's header and
// its glyphs are dark on light screens and light on navy ones.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inflateSync } from "node:zlib";

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith("--")).map((a) => a.slice(2).split("=")));
const OUT = args.out ?? "src/assets/landing/screens";
// Ports: override with --apiPort/--webPort/--cdpPort when another check is running
// (the build must target the same API port: LAYOUT_API_PORT=<apiPort> npm run build:layout).
const API = Number(args.apiPort ?? 5099);
const WEB = Number(args.webPort ?? 4181);
const ORIGIN = `http://127.0.0.1:${WEB}`;

// Wholesale buyer session for the portal shot (the fixture buyer token).
const WS_SEED = `localStorage.setItem("bimanage.wholesale.adunnifashion.token", "layout-buyer"); true`;
// Press a tab/button by its visible text, then let the page update.
const press = (text) => `(async () => { const b = [...document.querySelectorAll('button, [role="tab"], a')].find((e) => e.textContent.trim() === ${JSON.stringify(text)} && e.getBoundingClientRect().width > 0); if (b) b.click(); await new Promise((r) => setTimeout(r, 900)); return !!b; })()`;
const CTRL_K = `(async () => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true, bubbles: true })); await new Promise((r) => setTimeout(r, 500)); const i = document.querySelector('[role="dialog"] input'); if (i) { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(i, "linen"); i.dispatchEvent(new Event("input", { bubbles: true })); } await new Promise((r) => setTimeout(r, 1200)); return !!document.querySelector('[role="dialog"]'); })()`;

// Customer-facing wording is "the BiManage team" (BiTechTeam Limited is only the
// parent company, named in the site footer). Screens that still say BiTechTeam
// are shown with the approved wording until the app copy is updated.
const BRAND = `(() => { const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { if (n.nodeValue.includes("BiTechTeam")) n.nodeValue = n.nodeValue.replace(/The BiTechTeam team/g, "The BiManage team").replace(/the BiTechTeam team/g, "the BiManage team").replace(/BiTechTeam ·/g, "BiManage ·").replace(/BiTechTeam/g, "the BiManage team").replace(/^the BiManage team/, "The BiManage team"); } return true; })()`;

// [name, path, options]. Each is captured at desktop and phone size unless
// options.only says otherwise; options.seed runs before loading (localStorage),
// options.action after the page settles (press a tab, open Ctrl+K).
const SCREENS = [
  ["dashboard", "/dashboard"],
  ["dashboard-wholesale", "/dashboard", { action: press("Wholesale"), only: "desktop" }],
  ["dashboard-retail", "/dashboard", { action: press("Retail"), only: "desktop" }],
  ["channels", "/store/channels"],
  ["product-tiers", "/store/products/p1/channels"],
  ["inventory", "/inventory"],
  ["store", "/s/adunnifashion"],
  ["wholesale-portal", "/s/adunnifashion/wholesale", { seed: WS_SEED }],
  ["bisupplynet", "/bisupplynet/suppliers"],
  ["bisupplynet-tiers", "/bisupplynet/checkout/p1"],
  ["launch", "/start-a-business"],
  ["feli", "/feli"],
  ["search", "/dashboard", { action: CTRL_K, only: "desktop" }],
  ["checklist", "/onboarding/checklist"],
  ["orders", "/orders"],
  ["wallet", "/wallet"],
  ["reports", "/reports"],
].filter(([n]) => !args.only || args.only.split(",").includes(n));
// Keep in step with IPHONE in src/pages/landing/IPhoneFrame.tsx.
const IPHONE = { width: 440, height: 956, dpr: 3, statusBar: 62, homeInset: 34 };
const PROFILES = [
  { name: "desktop", width: 1280, height: 800, dpr: 1.5, mobile: false, quality: 72 },
  { name: "phone", width: IPHONE.width, height: IPHONE.height - IPHONE.statusBar, dpr: 2, mobile: true, quality: 70, inset: { top: 0, bottom: IPHONE.homeInset, left: 0, right: 0 } },
];

const BROWSER = [process.env.CHROME_PATH, "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) => p && existsSync(p));
if (!BROWSER) { console.error("No Chrome/Edge found; set CHROME_PATH."); process.exit(2); }
if (!existsSync("dist/index.html")) { console.error("No dist/: run `npm run build:layout` first."); process.exit(2); }
mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const kids = [];
process.on("exit", () => kids.forEach((k) => { try { k.kill(); } catch {} }));
kids.push(spawn(process.execPath, ["scripts/layout/mock-api.mjs", String(API)], { stdio: "ignore", env: { ...process.env, FIXTURE_OVERLAY: "scripts/marketing/sample-business.mjs", LAYOUT_LONG: "0" } }));
kids.push(spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--port", String(WEB), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore", env: { ...process.env, VITE_API_BASE_URL: `http://127.0.0.1:${API}/api`, VITE_SOCKET_URL: `http://127.0.0.1:${API}` } })); // CSP for this API
for (const u of [`http://127.0.0.1:${API}/api/auth/me`, ORIGIN]) {
  for (let t = 0; t < 120; t++) { try { if ((await fetch(u)).status < 500) break; } catch {} await sleep(250); }
}

const port = Number(args.cdpPort ?? 9460);
kids.push(spawn(BROWSER, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "shots-"))}`, "--no-first-run", "--hide-scrollbars", "--force-color-profile=srgb", "about:blank"], { stdio: "ignore" }));
let target;
for (let i = 0; i < 80 && !target; i++) { await sleep(250); try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === "page"); } catch {} }
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const pending = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) pending.get(m.id)(m), pending.delete(m.id); };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const evaluate = async (expression) => (await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })).result?.result?.value;
const SETTLE = `(async () => {
  for (let t = 0; t < 80; t++) {
    const busy = [...document.querySelectorAll('[role="status"]')].some((e) => e.getBoundingClientRect().width > 0 && /loading|opening|checking/i.test(e.textContent));
    if (document.querySelector('h1') && !busy) break;
    await new Promise((r) => setTimeout(r, 150));
  }
  try { await document.fonts.ready; } catch {}
  await Promise.all([...document.images].filter((i) => !i.complete).map((i) => new Promise((r) => { i.onload = i.onerror = r; setTimeout(r, 3000); })));
  // Hide transient chrome (server wake / new-version banners, toasts).
  for (const el of document.querySelectorAll('[data-transient], [role="alert"][data-banner]')) el.style.display = 'none';
  window.scrollTo(0, 0);
  await new Promise((r) => setTimeout(r, 600));
  return location.pathname;
})()`;

/** One pixel of the current page (CSS px), from a 1×1 PNG capture. */
async function pixel(x, y) {
  const png = Buffer.from((await send("Page.captureScreenshot", { format: "png", clip: { x, y, width: 1, height: 1, scale: 1 } })).result.data, "base64");
  const idat = [];
  let colorType = 2;
  for (let o = 8; o < png.length; ) {
    const len = png.readUInt32BE(o), type = png.toString("ascii", o + 4, o + 8);
    if (type === "IHDR") colorType = png[o + 17];
    if (type === "IDAT") idat.push(png.subarray(o + 8, o + 8 + len));
    o += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat)); // [filter, r, g, b(, a)]: one pixel, so no filter maths
  return colorType === 0 || colorType === 4 ? [raw[1], raw[1], raw[1]] : [raw[1], raw[2], raw[3]];
}
const hex = (c) => "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
const isDark = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b < 140;
const CHROME_FILE = join(OUT, "phone-chrome.json");
const chrome = existsSync(CHROME_FILE) ? JSON.parse(readFileSync(CHROME_FILE, "utf8")) : {};

await send("Page.enable");
await send("Page.navigate", { url: ORIGIN + "/login" });
await sleep(1500);
await evaluate(`localStorage.setItem("bimanage.session", "sample-business"); true`);

const made = [];
for (const p of PROFILES) {
  for (const [name, path, opt = {}] of SCREENS) {
    if (opt.only && opt.only !== p.name) continue;
    if (opt.seed) await evaluate(opt.seed);
    await send("Emulation.setDeviceMetricsOverride", { width: p.width, height: p.height, deviceScaleFactor: p.dpr, mobile: p.mobile });
    // The home-indicator safe area, so env(safe-area-inset-bottom) works (newer Chromium only).
    await send("Emulation.setSafeAreaInsetsOverride", { insets: p.inset ?? { top: 0, bottom: 0, left: 0, right: 0 } });
    await send("Page.navigate", { url: ORIGIN + path });
    await sleep(300);
    const landed = await evaluate(SETTLE);
    if (landed !== path.split("?")[0]) console.warn(`  ! ${name} (${p.name}) landed on ${landed}`);
    const file = `${name}-${p.name}`;
    // Some screens (FELI's chat) scroll themselves after loading: start at the top.
    await evaluate(`window.scrollTo(0, 0); new Promise((r) => setTimeout(() => r(window.scrollY), 300))`);
    await evaluate(BRAND);
    if (opt.action && !(await evaluate(opt.action))) console.warn(`  ! ${name} (${p.name}): action found nothing to press`);
    if (p.name === "phone") {
      // Status bar = the app's top colour; home indicator tone = the bottom's.
      const top = await pixel(3, 1), bottom = await pixel(3, p.height - 4);
      chrome[name] = { bar: hex(top), glyphs: isDark(top) ? "light" : "dark", home: isDark(bottom) ? "light" : "dark" };
    }
    const webp = await send("Page.captureScreenshot", { format: "webp", quality: p.quality });
    writeFileSync(join(OUT, `${file}.webp`), Buffer.from(webp.result.data, "base64"));
    made.push(file);
    console.log(`  ✓ ${file}`);
  }
}
writeFileSync(CHROME_FILE, JSON.stringify(Object.fromEntries(Object.entries(chrome).sort()), null, 2) + "\n");
console.log(`${made.length} screens → ${OUT}`);
// Close the headless browser properly (killing the launcher can leave Edge running).
ws.close();
try {
  const bws = new WebSocket((await (await fetch(`http://127.0.0.1:${port}/json/version`)).json()).webSocketDebuggerUrl);
  await Promise.race([new Promise((r) => (bws.onopen = r)), sleep(2000)]);
  bws.send(JSON.stringify({ id: 1, method: "Browser.close" }));
  await sleep(1000);
} catch {}
process.exit(0);
