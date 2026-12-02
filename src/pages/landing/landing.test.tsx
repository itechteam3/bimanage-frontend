import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { readFileSync } from "node:fs";
import { tokenStore } from "@/lib/auth/tokenStore";
import { serverStatus } from "@/lib/api/serverStatus";
import { installFakeBackend, renderApp, type FakeBackend } from "@/test/fakeBackend";
import { installFakeSockets } from "@/test/fakeSocket";
import { FEATURED_FAQS } from "./faq";
import { STARTUP_PACKAGES_FIXTURE } from "@/test/fixtures/startupPackages";

const PLANS = {
  currency: "NGN",
  plans: [
    { id: "freemium", name: "Freemium", description: "Get started for free", price: { monthly: 0, yearly: 0 }, credits: 100, features: { inventory: true, orders: true, store: "view_only" }, pricesConfirmed: true },
    { id: "standard", name: "Standard", description: "Core business tools", price: { monthly: 17500, yearly: 175000 }, credits: "unlimited", features: { inventory: true, orders: true, invoices: true, store: true }, pricesConfirmed: false },
  ],
  startupPackages: STARTUP_PACKAGES_FIXTURE,
};
const STATS = (show: boolean) => ({ businesses: { count: 1234, show }, storesLive: { count: 87, show }, ordersProcessed: { count: 9876, show: false }, reviews: { count: 0, average: 0, show: false } });

let fb: FakeBackend;
beforeEach(() => {
  serverStatus.set("up");
  installFakeSockets();
  tokenStore.clear();
  fb = installFakeBackend();
  fb.handlers["GET /public/plans"] = () => [200, PLANS];
  fb.handlers["GET /public/stats"] = () => [200, STATS(false)];
  fb.handlers["GET /reviews"] = () => [200, { reviews: [], total: 0, page: 1, totalPages: 0, stats: { averageRating: 0, totalReviews: 0, ratingBreakdown: {} } }];
  fb.handlers["GET /support/faqs"] = () => [200, [{ _id: "f1", question: "How do payouts work?", answer: "Earnings become available when an order completes.", category: "wallet" }]];
  // jsdom has no IntersectionObserver: the page must still show everything.
  vi.stubGlobal("IntersectionObserver", undefined);
});
afterEach(() => {
  tokenStore.clear();
  vi.unstubAllGlobals();
});
const last = (key: string) => [...fb.calls].reverse().find((c) => c.key === key);

describe("landing page (/)", () => {
  it("signed-out visitors see the landing page with sign-in and sign-up links", async () => {
    renderApp("/");
    expect(await screen.findByRole("heading", { level: 1, name: /sell more, stay in stock and get paid/i })).toBeInTheDocument();
    const nav = screen.getByRole("banner");
    expect(within(nav).getAllByRole("link", { name: "Sign in" })[0]).toHaveAttribute("href", "/login");
    expect(within(nav).getAllByRole("link", { name: "Get started" })[0]).toHaveAttribute("href", "/register");
    for (const a of screen.getAllByRole("link", { name: /get started free/i })) expect(a).toHaveAttribute("href", "/register");
    expect(document.body.textContent).not.toMatch(/(^|[^B])iManage/); // never the Figma typo "iManage"
  });

  it("signed-in people still see the landing page at /, with Go to dashboard instead of sign-in buttons", async () => {
    tokenStore.set("tok");
    const router = renderApp("/");
    expect(await screen.findByRole("heading", { level: 1, name: /sell more, stay in stock and get paid/i })).toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByRole("link", { name: "Go to dashboard" }).length).toBeGreaterThan(1));
    for (const a of screen.getAllByRole("link", { name: "Go to dashboard" })) expect(a).toHaveAttribute("href", "/start");
    expect(screen.queryByRole("link", { name: "Sign in" })).toBeNull();
    expect(screen.queryByRole("link", { name: /get started free/i })).toBeNull();
    expect(router.state.location.pathname).toBe("/");
  });

  it("/start opens the signed-in start page (the dashboard by default)", async () => {
    tokenStore.set("tok");
    const router = renderApp("/start");
    await waitFor(() => expect(router.state.location.pathname).toBe("/dashboard"));
  });

  it("/home redirects to /", async () => {
    const router = renderApp("/home");
    await waitFor(() => expect(router.state.location.pathname).toBe("/"));
  });

  it("never links to the internal admin area", async () => {
    renderApp("/");
    await screen.findByRole("heading", { level: 1 });
    for (const a of document.querySelectorAll("a[href]")) expect(a.getAttribute("href")).not.toMatch(/^\/admin/);
    expect(document.body.textContent).not.toMatch(/admin area|platform admin|two-step sign-in for admins/i);
  });

  it("pricing comes from the API, with a monthly/yearly toggle and startup packages", async () => {
    const user = userEvent.setup();
    renderApp("/");
    const pricing = await screen.findByRole("heading", { name: /start free, upgrade when you're ready/i });
    const section = pricing.closest("section")!;
    expect(await within(section).findByText("₦17,500")).toBeInTheDocument();
    expect(within(section).getByText(/introductory and may change/i)).toBeInTheDocument();
    await user.click(within(section).getByRole("radio", { name: "yearly" }));
    expect(within(section).getByText("₦175,000")).toBeInTheDocument();
    const starter = within(section).getByRole("region", { name: "Starter package" });
    expect(within(starter).getByText("₦199,999")).toBeInTheDocument();
    expect(within(section).getByRole("table", { name: /features in each startup package/i })).toBeInTheDocument();
    expect(within(section).getByText(/live online store \(view only\)/i)).toBeInTheDocument();
    expect(last("GET /public/plans")).toBeTruthy();
  });

  it("shows real numbers only when the server says they're worth showing", async () => {
    renderApp("/");
    await screen.findByRole("heading", { level: 1 });
    await waitFor(() => expect(last("GET /public/stats")).toBeTruthy());
    expect(screen.queryByRole("region", { name: /bimanage in numbers/i })).toBeNull();
  });

  it("counts up real numbers when shown", async () => {
    fb.handlers["GET /public/stats"] = () => [200, STATS(true)];
    renderApp("/");
    const region = await screen.findByRole("region", { name: /bimanage in numbers/i });
    expect(within(region).getByText("1,234")).toBeInTheDocument();
    expect(within(region).getByText("87")).toBeInTheDocument();
    expect(within(region).queryByText(/orders processed/i)).toBeNull();
  });

  it("leaves out the reviews section when there are no approved reviews", async () => {
    renderApp("/");
    await screen.findByRole("heading", { level: 1 });
    expect(screen.queryByRole("heading", { name: /what businesses say/i })).toBeNull();
  });

  it("shows approved reviews from the public API when there are some", async () => {
    fb.handlers["GET /reviews"] = () => [200, { reviews: [{ _id: "r1", headline: "Saves me hours", rating: 5, review: "Orders and stock in one place.", reviewer: { name: "Tola", avatar: "https://res.cloudinary.com/x/image/upload/tola.jpg" }, businessName: "Tola Foods" }], total: 1, page: 1, totalPages: 1, stats: { averageRating: 5, totalReviews: 1, ratingBreakdown: {} } }];
    renderApp("/");
    expect(await screen.findByText("Saves me hours")).toBeInTheDocument();
    expect(document.querySelector('img[src="https://res.cloudinary.com/x/image/upload/tola.jpg"]')).toBeTruthy(); // their BiManage photo
    expect(screen.getByRole("link", { name: /read all reviews/i })).toHaveAttribute("href", "/reviews");
  });

  it("FAQ preview shows only the featured questions, with See all FAQs going to /faq (no FAQPage markup here)", async () => {
    renderApp("/");
    const section = (await screen.findByRole("heading", { name: "Questions, answered" })).closest("section")!;
    const questions = within(section).getAllByRole("button", { expanded: false }).map((b) => b.textContent);
    expect(questions).toEqual(FEATURED_FAQS.map((f) => f.q));
    expect(questions.length).toBeGreaterThanOrEqual(5);
    expect(questions.length).toBeLessThanOrEqual(7);
    expect(within(section).queryByText("How do payouts work?")).toBeNull(); // help-centre answers live on /faq
    expect(within(section).getByRole("link", { name: "See all FAQs" })).toHaveAttribute("href", "/faq");
    expect(within(screen.getByRole("navigation", { name: "Main" })).getByRole("link", { name: "FAQ" })).toHaveAttribute("href", "/faq");
    expect(document.querySelector('script[type="application/ld+json"]#faq-jsonld')).toBeNull();
  });

  it('product screenshots have alt text and no "Sample data" badge', async () => {
    renderApp("/");
    await screen.findByRole("heading", { level: 1 });
    expect(screen.queryByText("Sample data")).toBeNull();
    const shots = screen.getAllByRole("img").filter((i) => (i.getAttribute("src") ?? "").includes("screens/") || /screens/.test(i.getAttribute("src") ?? ""));
    expect(shots.length).toBeGreaterThan(1);
    for (const img of shots) expect(img.getAttribute("alt")).toMatch(/bimanage/i);
  });

  it("the hero fills the screen and has a scroll hint to the dashboard section", async () => {
    renderApp("/");
    const h1 = await screen.findByRole("heading", { level: 1 });
    const hero = h1.closest("section") as HTMLElement;
    expect(hero).toHaveClass("lp-hero-full");
    const hint = within(hero).getByRole("link", { name: "Scroll to the dashboard" });
    expect(hint).toHaveAttribute("href", "#lp-dashboard");
    expect(document.getElementById("lp-dashboard")).toHaveAccessibleName("Everything your business needs, in one dashboard");
  });

  it("the hero has the FELI badge, a trust row of true facts and decorative sample cards", async () => {
    renderApp("/");
    const h1 = await screen.findByRole("heading", { level: 1 });
    const hero = h1.closest("section") as HTMLElement;
    expect(within(hero).getByText("Meet FELI, your AI business assistant")).toBeInTheDocument();
    const trust = within(hero).getByRole("list", { name: "Why it's easy to start" });
    expect(within(trust).getAllByRole("listitem").map((li) => li.textContent)).toEqual(["14-day free trial", "Payments through Paystack", "Works on phone and laptop"]);
    // The trial length matches what the backend grants and the FAQ says.
    expect(readFileSync("src/pages/landing/faq.ts", "utf8")).toContain("14-day free trial");
    // Sample "live" cards (desktop cluster + phone pair): hidden from screen readers.
    const cards = [...hero.querySelectorAll(".lp-hcard")];
    expect(cards.length).toBe(6);
    for (const c of cards) expect(c.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(hero.textContent).toContain("₦45,000");
    expect(within(hero).queryByRole("img", { name: /feli/i })).toBeNull();
    expect(hero.textContent).not.toMatch(/[–—]/);
  });

  it("How it works: four numbered steps with icons, no images, and sign-up buttons", async () => {
    renderApp("/");
    await screen.findByRole("heading", { level: 1 });
    const section = document.getElementById("how-it-works") as HTMLElement;
    const steps = within(within(section).getByRole("list")).getAllByRole("listitem");
    expect(steps.map((li) => within(li).getByRole("heading", { level: 3 }).textContent)).toEqual(["Sign up", "Choose how you sell", "Add products and prices", "Sell and get paid"]);
    steps.forEach((li, i) => {
      expect(li).toHaveTextContent(`Step ${i + 1}`);
      expect(li.querySelector("svg")).not.toBeNull();
      expect(li.querySelector("img")).toBeNull();
    });
    expect(steps[0]).toHaveTextContent("Create your account and verify your email. It takes minutes.");
    expect(within(section).getAllByRole("link").map((a) => a.getAttribute("href"))).toContain("/register");
  });

  it("Who it's for: retailers, wholesalers, both and people starting a business", async () => {
    renderApp("/");
    const section = await screen.findByRole("region", { name: "Built for the way you sell" });
    expect(within(section).getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual(["Retailers", "Wholesalers and distributors", "Retail and wholesale", "Starting a business"]);
    expect(section.textContent).not.toMatch(/₦|NGN|[–—]/);
  });

  it("features are organised in the six areas, each with real screenshots and no prices", async () => {
    const user = userEvent.setup();
    renderApp("/");
    const section = await screen.findByRole("region", { name: "One app, organised the way a business runs" });
    const tabs = within(section).getAllByRole("tab");
    expect(tabs.map((t) => t.textContent)).toEqual(["Start", "Source", "Sell", "Manage", "Understand", "Grow"]);
    const seen: string[] = [];
    for (const tab of tabs) {
      await user.click(tab);
      expect(tab).toHaveAttribute("aria-selected", "true");
      const panel = within(section).getByRole("tabpanel");
      const imgs = within(panel).getAllByRole("img").filter((i) => /screens\//.test(i.getAttribute("src") ?? ""));
      expect(imgs.length).toBeGreaterThan(0);
      seen.push(panel.textContent ?? "");
    }
    const text = seen.join(" ");
    expect(text).toMatch(/filed by an authorised agent/i);
    expect(text).toMatch(/held in escrow until you confirm delivery/i);
    expect(text).toMatch(/prices stay hidden until you approve them/i);
    expect(text).toMatch(/source and dates/i);
    expect(text).toMatch(/quiet hours/i);
    expect(text).toMatch(/Ctrl\+K/);
    expect(text).not.toMatch(/₦|NGN|\d{1,3},\d{3}/); // Start a Business is quoted per request
    expect(text).not.toMatch(/BiTechTeam|Buy 13|[–—]/);
    // Sell has several screens to switch between.
    await user.click(tabs[2]!);
    const group = within(section).getByRole("group", { name: "Sell screens" });
    expect(within(group).getAllByRole("button").map((b) => b.textContent)).toEqual(["Selling channels", "Wholesale tiers", "Online store", "Wholesale portal"]);
    await user.click(within(group).getByRole("button", { name: "Wholesale portal" }));
    expect(within(section).getByAltText("Wholesale portal in BiManage.")).toBeInTheDocument();
  });

  it("signed out, feature links sign up first; signed in they go straight to the feature", async () => {
    renderApp("/");
    const section = await screen.findByRole("region", { name: "One app, organised the way a business runs" });
    expect(within(within(section).getByRole("tabpanel")).getByRole("link", { name: /see start a business/i })).toHaveAttribute("href", "/register");
  });

  it("signed in, the feature link goes straight to the feature", async () => {
    tokenStore.set("tok");
    renderApp("/");
    const section = await screen.findByRole("region", { name: "One app, organised the way a business runs" });
    await waitFor(() => expect(within(section).getByRole("link", { name: /see start a business/i })).toHaveAttribute("href", "/start-a-business"));
  });

  it("trust signals are the true ones, and the page never says BiTechTeam outside the footer", async () => {
    renderApp("/");
    const section = await screen.findByRole("region", { name: "Built to protect your money and your data" });
    expect(within(section).getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual([
      "Payments through Paystack", "No card details on BiManage", "Escrow on BiSupplyNet", "Roles and permissions", "You control what FELI sees", "Uploads are checked", "Your data stays yours", "Stronger passwords", "Session control",
    ]);
    await screen.findByRole("heading", { name: "Everything your business needs, in one dashboard" });
    const footer = document.querySelector("footer") as HTMLElement;
    const main = (document.body.textContent ?? "").replace(footer.textContent ?? "", "");
    expect(main).not.toMatch(/BiTechTeam|Buy 13/);
    expect(footer.textContent).toMatch(/BiManage, a product of BiTechTeam Limited/);
    expect(within(footer).getByRole("link", { name: "BiTechTeam Limited" })).toHaveAttribute("href", "https://bitechteam.org");
  });

  it("no founder names, titles or founding dates on the landing page, its FAQ or its search data", async () => {
    renderApp("/");
    await screen.findByRole("heading", { name: "Everything your business needs, in one dashboard" });
    const NO = /Inyima|Ayanlere|CEO|CTO|co-founder|founder|founded|June 2023|December 2025/i;
    expect(document.body.textContent ?? "").not.toMatch(NO);
    expect(screen.queryByRole("heading", { name: "About BiManage" })).toBeNull();
    const { ALL_FAQS } = await import("./faq");
    for (const f of ALL_FAQS) expect(`${f.q} ${f.a.join(" ")}`).not.toMatch(NO);
    const html = readFileSync("index.html", "utf8");
    expect(html).not.toMatch(NO);
    expect(html).not.toMatch(/BiTechTeam/);
  });

  it("plan comparison is built from the API plans", async () => {
    renderApp("/");
    await screen.findByRole("heading", { name: "Freemium" });
    const table = screen.getByRole("table", { name: "Features in each plan" });
    expect(within(table).getAllByRole("columnheader").map((c) => c.textContent)).toEqual(["Feature", "Freemium", "Standard"]);
    expect(within(table).getByRole("row", { name: /daily use/i })).toHaveTextContent("100 credits");
    expect(within(table).getByRole("row", { name: /daily use/i })).toHaveTextContent("Unlimited");
  });

  it("the dashboard section switches between combined, retail and wholesale views", async () => {
    const user = userEvent.setup();
    renderApp("/");
    const preview = await screen.findByRole("region", { name: "Everything your business needs, in one dashboard" });
    const tabs = within(preview).getAllByRole("tab");
    expect(tabs.map((t) => t.textContent)).toEqual(["Combined", "Retail", "Wholesale"]);
    await user.click(tabs[2]!);
    expect(within(preview).getByAltText(/The BiManage wholesale dashboard/)).toBeInTheDocument();
  });

  it("no em or en dashes anywhere in the landing page text", async () => {
    renderApp("/");
    await screen.findByRole("heading", { level: 1 });
    await screen.findByRole("heading", { name: "Everything your business needs, in one dashboard" });
    expect(document.body.textContent).not.toMatch(/[\u2013\u2014]/);
  });

  it("the hero stands alone; the dashboard screenshots are in their own section right after it", async () => {
    renderApp("/");
    const h1 = await screen.findByRole("heading", { level: 1 });
    const hero = h1.closest("section") as HTMLElement;
    expect(hero.querySelectorAll("figure")).toHaveLength(0);
    const preview = screen.getByRole("region", { name: "Everything your business needs, in one dashboard" });
    expect(hero.nextElementSibling).toBe(preview);
    expect(within(preview).getByAltText(/The BiManage business dashboard/)).toBeInTheDocument();
    expect(within(preview).getByAltText("The BiManage dashboard on a phone.")).toBeInTheDocument();
  });

  it("phone screenshots sit in the drawn iPhone frame, below a decorative status bar", async () => {
    renderApp("/");
    await screen.findByRole("heading", { level: 1 });
    const phone = screen.getByAltText("The BiManage dashboard on a phone.");
    // Captured at the iPhone 18 Pro Max width, below the 62 pt status bar; below the hero, so lazy.
    expect(phone).toHaveAttribute("width", "440");
    expect(phone).toHaveAttribute("height", "894");
    expect(phone).toHaveAttribute("loading", "lazy");
    const frame = phone.closest("figure.lp-phone") as HTMLElement;
    expect(frame).not.toBeNull();
    const status = frame.querySelector(".lp-phone-status") as HTMLElement;
    expect(status).toHaveAttribute("aria-hidden", "true");
    expect(status).toHaveTextContent("9:41");
    expect(frame.querySelector(".lp-phone-island")).not.toBeNull();
    // Feature showcase phones are lazy.
    expect(screen.getByAltText("Start a Business in BiManage on a phone.")).toHaveAttribute("loading", "lazy");
  });

  it("every Contact us link goes to /contact (navbar, mobile menu, footer)", async () => {
    const user = userEvent.setup();
    renderApp("/");
    await screen.findByRole("heading", { level: 1 });
    expect(screen.queryByRole("button", { name: "Contact us" })).toBeNull();
    expect(within(screen.getByRole("navigation", { name: "Main" })).getByRole("link", { name: "Contact us" })).toHaveAttribute("href", "/contact");
    expect(within(screen.getByRole("navigation", { name: "Footer" })).getByRole("link", { name: "Contact us" })).toHaveAttribute("href", "/contact");
    await user.click(screen.getByRole("button", { name: "Open menu" }));
    expect(within(screen.getByRole("navigation", { name: "Menu" })).getByRole("link", { name: "Contact us" })).toHaveAttribute("href", "/contact");
    const links = screen.getAllByRole("link", { name: "Contact us" });
    expect(links).toHaveLength(3);
    for (const a of links) expect(a).toHaveAttribute("href", "/contact");
  });

  it("newsletter signup posts the email and shows the confirmation message", async () => {
    fb.handlers["POST /public/newsletter"] = () => [202, { message: "Check your inbox to confirm your subscription." }];
    const user = userEvent.setup();
    renderApp("/");
    await screen.findByRole("heading", { level: 1 });
    await user.type(screen.getByLabelText("Email address"), "ada@example.com");
    await user.click(screen.getByRole("button", { name: "Subscribe" }));
    expect(await screen.findByText(/check your inbox/i)).toBeInTheDocument();
    expect(last("POST /public/newsletter")?.body).toEqual({ email: "ada@example.com", website: "" });
  });
});

describe("newsletter links", () => {
  it("confirm posts the signed link and shows the result", async () => {
    fb.handlers["POST /public/newsletter/confirm"] = () => [200, { message: "You're subscribed.", valid: true, status: "confirmed" }];
    renderApp("/newsletter/confirm?e=abc&t=sig");
    expect(await screen.findByText("You're subscribed.")).toBeInTheDocument();
    expect(last("POST /public/newsletter/confirm")?.body).toEqual({ e: "abc", t: "sig" });
  });

  it("a bad link shows the server's message", async () => {
    fb.handlers["POST /public/newsletter/unsubscribe"] = () => [400, { message: "This link isn't valid.", valid: false }];
    renderApp("/newsletter/unsubscribe?e=abc&t=bad");
    expect(await screen.findByRole("alert")).toHaveTextContent(/isn't valid/i);
  });
});

describe("SEO for /", () => {
  it("the sitemap lists / first and never /admin", async () => {
    const { sitemapXml, robotsTxt } = await import("../../../api/_lib/seo.js");
    const xml = sitemapXml("https://bimanage-frontend.vercel.app", null);
    expect(xml).toContain("<loc>https://bimanage-frontend.vercel.app/</loc><priority>1.0</priority>");
    expect(xml).not.toContain("/admin");
    expect(robotsTxt("https://x").split("\n").filter((l) => /^Allow/.test(l))).toEqual(["Allow: /"]);
  });

  it("index.html has the logo in structured data and the share tags", () => {
    const html = readFileSync("index.html", "utf8");
    expect(html).toContain('"logo": "%VITE_PUBLIC_SITE_URL%/icon-512.png"');
    expect(html).toContain('property="og:image" content="%VITE_PUBLIC_SITE_URL%/og-image.png"');
    expect(html).toContain('rel="icon" href="/favicon.ico"');
  });
});
