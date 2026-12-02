import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { tokenStore } from "@/lib/auth/tokenStore";
import { serverStatus } from "@/lib/api/serverStatus";
import { installFakeBackend, renderApp, type FakeBackend } from "@/test/fakeBackend";
import { MOBILE_TABS, MORE_MENU, NAV_AREAS, SIDEBAR_NAV, activeNav, areaFor } from "@/config/navigation";
import { buildChecklist } from "@/lib/onboarding/checklist";
import { WHATS_NEW } from "./WhatsNew";

// The six-area navigation (Start, Source, Sell, Manage, Understand, Grow),
// the getting-started checklist grouped by area, and "What's new".

let fb: FakeBackend;
beforeEach(() => {
  localStorage.clear();
  tokenStore.set("tok");
  serverStatus.set("up");
  fb = installFakeBackend();
  fb.handlers["GET /subscriptions/current"] = () => [200, { plan: "standard", status: "active", features: {} }];
});
afterEach(() => {
  vi.restoreAllMocks();
  tokenStore.clear();
});

const STEPS_V2 = {
  completedCount: 5,
  totalSteps: 7,
  isComplete: false,
  percentage: 71,
  extraCompleted: 1,
  extraTotal: 5,
  areas: [
    { key: "start", label: "Start", total: 5, completed: 5 },
    { key: "source", label: "Source", total: 1, completed: 0 },
    { key: "sell", label: "Sell", total: 4, completed: 1 },
    { key: "manage", label: "Manage", total: 1, completed: 0 },
    { key: "understand", label: "Understand", total: 1, completed: 0 },
    { key: "grow", label: "Grow", total: 0, completed: 0 },
  ],
  steps: [
    { key: "accountCreated", area: "start", core: true, label: "Create your account", description: "", completed: true, link: "/settings" },
    { key: "emailVerified", area: "start", core: true, label: "Verify your email address", description: "", completed: true, link: "/verify" },
    { key: "businessProfileComplete", area: "start", core: true, label: "Complete your business profile", description: "", completed: true, link: "/onboarding/business" },
    { key: "logoUploaded", area: "start", core: true, label: "Upload your business logo", description: "", completed: true, link: "/onboarding/business" },
    { key: "firstProductAdded", area: "sell", core: true, label: "Add your first product", description: "", completed: true, link: "/inventory" },
    { key: "firstOrderCreated", area: "sell", core: true, label: "Create your first order", description: "", completed: false, link: "/orders" },
    { key: "storeCreated", area: "sell", core: true, label: "Set up your online store", description: "", completed: false, link: "/store/create" },
  ],
  extraSteps: [
    { key: "sellingChannelsChosen", area: "start", core: false, label: "Choose how you sell", description: "", completed: true, link: "/settings/channels" },
    { key: "firstSupplyOrder", area: "source", core: false, label: "Restock from a verified supplier", description: "Buy on BiSupplyNet.", completed: false, link: "/bisupplynet/suppliers" },
    { key: "storePublished", area: "sell", core: false, label: "Publish your online store", description: "", completed: false, link: "/store/create" },
    { key: "teamInvited", area: "manage", core: false, label: "Invite your team", description: "", completed: false, link: "/settings/team" },
    { key: "askedFeli", area: "understand", core: false, label: "Ask FELI about your business", description: "", completed: false, link: "/feli" },
    { key: "launchHub", area: "grow", core: false, optional: true, label: "Explore Start a Business", description: "", completed: false, link: "/start-a-business" },
  ],
};

describe("navigation config", () => {
  it("has the six areas in order, every destination once, and never the admin console", () => {
    expect(NAV_AREAS.map((a) => a.label)).toEqual(["Start", "Source", "Sell", "Manage", "Understand", "Grow"]);
    const all = NAV_AREAS.flatMap((a) => a.items.map((i) => i.to));
    expect(new Set(all).size).toBe(all.length);
    expect(all.some((to) => to.startsWith("/admin"))).toBe(false);
    // Everything the old sidebar had is still reachable.
    for (const to of ["/dashboard", "/start-a-business", "/inventory", "/sales", "/orders", "/customers", "/reports", "/projects", "/settings/team", "/store", "/bisupplynet", "/wallet", "/feli", "/social", "/support", "/subscription", "/settings"])
      expect(SIDEBAR_NAV.some((i) => i.to === to)).toBe(true);
  });

  it("maps paths to their area (most specific wins)", () => {
    expect(areaFor("/dashboard")).toBe("start");
    expect(areaFor("/bisupplynet/orders/1")).toBe("source");
    expect(areaFor("/store/orders")).toBe("sell");
    expect(areaFor("/store/domain")).toBe("grow");
    expect(areaFor("/settings/team/invite")).toBe("manage");
    expect(areaFor("/feli")).toBe("understand");
    expect(areaFor("/nowhere")).toBeUndefined();
  });

  it("phone tab bar follows Figma: Home, Products, Orders, Store, More; More is grouped by area", () => {
    expect(MOBILE_TABS.map((t) => t.label)).toEqual(["Home", "Products", "Orders", "Store", "More"]);
    expect(MORE_MENU.map((g) => g.title)).toEqual(["Start", "Source", "Sell", "Manage", "Understand", "Grow"]);
    expect(MORE_MENU.flatMap((g) => g.items).every((i) => i.description.length > 0)).toBe(true);
  });
});

describe("sidebar", () => {
  it("groups links under area headings that fold away and are remembered", async () => {
    const user = userEvent.setup();
    renderApp("/dashboard");
    await screen.findByRole("heading", { level: 1, name: /dashboard$/i });
    const nav = screen.getAllByRole("navigation", { name: "Main" })[0]!;
    const sell = within(nav).getByRole("button", { name: /^Sell/ });
    expect(sell).toHaveAttribute("aria-expanded", "true");
    const group = within(nav).getByRole("list", { name: "Sell" });
    expect(within(group).getByRole("link", { name: "Orders" })).toHaveAttribute("href", "/orders");
    expect(within(group).getByRole("link", { name: "Invoices" })).toHaveAttribute("href", "/invoices");
    await user.click(sell);
    expect(sell).toHaveAttribute("aria-expanded", "false");
    expect(group).not.toBeVisible();
    expect(JSON.parse(localStorage.getItem("bimanage.nav.collapsed")!)).toEqual(["grow", "sell"]);
    // The area holding the current page is in the Start group, still open.
    expect(within(nav).getByRole("link", { name: "Dashboard" })).toHaveAttribute("aria-current", "page");
    expect(within(nav).getByRole("link", { name: "Getting started" })).toHaveAttribute("href", "/onboarding/checklist");
  });

  it("Grow starts folded; wholesale and FELI sub-pages are in the nav", async () => {
    renderApp("/dashboard");
    await screen.findByRole("heading", { level: 1, name: /dashboard$/i });
    const nav = screen.getAllByRole("navigation", { name: "Main" })[0]!;
    expect(within(nav).getByRole("button", { name: /^Grow/ })).toHaveAttribute("aria-expanded", "false");
    expect(within(nav).getByRole("button", { name: /^Sell/ })).toHaveAttribute("aria-expanded", "true");
    expect(within(nav).getByRole("link", { name: "Wholesale buyers" })).toHaveAttribute("href", "/store/wholesale/buyers");
    expect(within(nav).getByRole("link", { name: "Wholesale publishing" })).toHaveAttribute("href", "/store/wholesale/publish");
    expect(within(nav).getByRole("link", { name: "What FELI can see" })).toHaveAttribute("href", "/feli/data-access");
    expect(within(nav).getByRole("link", { name: "FELI history" })).toHaveAttribute("href", "/feli/history");
  });

  it("opening a page in a folded area unfolds it", async () => {
    localStorage.setItem("bimanage.nav.collapsed", JSON.stringify(["understand"]));
    fb.handlers["GET /reports/overview"] = () => [500, { message: "x" }];
    renderApp("/feli");
    const nav = (await screen.findAllByRole("navigation", { name: "Main" }))[0]!;
    await waitFor(() => expect(within(nav).getByRole("button", { name: /^Understand/ })).toHaveAttribute("aria-expanded", "true"));
    expect(within(nav).getByRole("link", { name: "FELI AI" })).toHaveAttribute("aria-current", "page");
  });

  it("hides areas with nothing the role can use", async () => {
    fb.handlers["GET /settings/my-role"] = () => [200, { role: "staff", permissions: { accessBiSupplyNet: false, sellOnBiSupplyNet: false }, businessId: "b1" }];
    renderApp("/dashboard");
    await screen.findByRole("heading", { level: 1, name: /dashboard$/i });
    const nav = screen.getAllByRole("navigation", { name: "Main" })[0]!;
    await waitFor(() => expect(within(nav).queryByRole("button", { name: /^Source/ })).toBeNull());
    expect(within(nav).queryByRole("link", { name: "Wallet" })).toBeNull();
    expect(within(nav).getByRole("button", { name: /^Sell/ })).toBeInTheDocument();
  });

  it("the phone tab bar has the Figma tabs", async () => {
    renderApp("/dashboard");
    const tabs = await screen.findByRole("navigation", { name: "Quick links" });
    expect(within(tabs).getAllByRole("link").map((a) => a.textContent)).toEqual(["Home", "Products", "Orders", "Store", "More"]);
  });

  it("More lists sections under the six area headings", async () => {
    renderApp("/more");
    await screen.findByRole("heading", { name: "More", level: 1 });
    const main = screen.getByRole("main");
    expect(within(main).getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["Start", "Source", "Sell", "Manage", "Understand", "Grow"]);
    expect(within(main).getByRole("link", { name: /^Store domain/ })).toHaveAttribute("href", "/store/domain");
  });
});

describe("getting-started checklist", () => {
  it("groups steps by area and counts the newer ones too (suggestions never count)", () => {
    const c = buildChecklist(STEPS_V2);
    expect(c.areas.map((a) => a.key)).toEqual(["start", "source", "sell", "manage", "understand", "grow"]);
    expect(c.total).toBe(12);
    expect(c.completed).toBe(6);
    expect(c.next.map((s) => s.key)).toEqual(["firstSupplyOrder", "firstOrderCreated", "storeCreated"]);
    expect(c.areas.find((a) => a.key === "grow")).toMatchObject({ total: 0, completed: 0 });
  });

  it("works with older responses that have no areas or extra steps", () => {
    const c = buildChecklist({ ...STEPS_V2, areas: undefined, extraSteps: undefined, steps: STEPS_V2.steps.map(({ area: _a, core: _c, ...s }) => s) });
    expect(c.areas.map((a) => a.key)).toEqual(["start", "sell"]);
    expect(c.total).toBe(7);
    expect(c.completed).toBe(5);
  });

  it("the page lists every step under its area", async () => {
    fb.handlers["GET /onboarding/steps"] = () => [200, STEPS_V2];
    renderApp("/onboarding/checklist");
    expect(await screen.findByRole("heading", { name: "Getting started", level: 1 })).toBeInTheDocument();
    const source = await screen.findByRole("region", { name: /^Source/ });
    expect(within(source).getByRole("link", { name: /Restock from a verified supplier \(to do\)/ })).toHaveAttribute("href", "/bisupplynet/suppliers");
    const grow = screen.getByRole("region", { name: /^Grow/ });
    expect(within(grow).getByRole("link", { name: /Explore Start a Business \(suggestion\)/ })).toBeInTheDocument();
    expect(screen.getByText("6 of 12 complete. Finish each step when you're ready.")).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/Buy 13|—/);
  });

  it("the dashboard card shows progress by area and the next steps, and can be hidden", async () => {
    const user = userEvent.setup();
    fb.handlers["GET /onboarding/steps"] = () => [200, STEPS_V2];
    renderApp("/dashboard");
    const card = (await screen.findByRole("heading", { name: "Finish setting up your business" })).closest("section")!;
    expect(within(card).getByText("6 of 12 steps done")).toBeInTheDocument();
    expect(within(card).getByRole("list", { name: "Progress by area" }).textContent).toContain("Source 0/1");
    expect(within(card).getByRole("link", { name: "Restock from a verified supplier" })).toHaveAttribute("href", "/bisupplynet/suppliers");
    expect(within(card).getByRole("link", { name: "See all steps" })).toHaveAttribute("href", "/onboarding/checklist");
    await user.click(within(card).getByRole("button", { name: /Hide/ }));
    expect(screen.queryByRole("heading", { name: "Finish setting up your business" })).toBeNull();
    expect(localStorage.getItem("bimanage.checklist.hidden")).toBe("1");
  });
});

describe("What's new", () => {
  it("shows a dot until opened, then lists the features with internal links", async () => {
    const user = userEvent.setup();
    renderApp("/dashboard");
    await screen.findByRole("heading", { level: 1, name: /dashboard$/i });
    const trigger = screen.getAllByRole("button", { name: "What's new (new features)" })[0]!;
    expect(trigger.querySelector("[data-unseen-dot]")).not.toBeNull();
    await user.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: "What's new in BiManage" });
    for (const item of WHATS_NEW) expect(within(dialog).getByRole("heading", { name: item.title })).toBeInTheDocument();
    expect(within(dialog).getAllByRole("link").every((a) => a.getAttribute("href")!.startsWith("/"))).toBe(true);
    expect(dialog.textContent).not.toMatch(/Buy 13|—/);
    expect(screen.getAllByRole("button", { name: "What's new" }).length).toBeGreaterThan(0);
    expect(localStorage.getItem("bimanage.whatsnew.seen")).toBe(WHATS_NEW[0]!.id);
  });
});

// Live bug (2026-12-01): on /store/wholesale/buyers the "Online Store" item
// vanished. Every parent of a sub-page matched as active too, and the active
// text colour (brand navy) on the navy sidebar made it invisible. Only the most
// specific item is highlighted now; every other item keeps its normal look.
describe("sub-pages keep every item in their group visible", () => {
  const CASES: Array<[path: string, label: string]> = [
    ["/store/wholesale/buyers", "Wholesale buyers"],
    ["/store/wholesale/publish", "Wholesale publishing"],
    ["/store/products", "Online Store"],
    ["/store/channels/wholesale", "Online Store"],
    ["/store/domain", "Store domain"],
    ["/inventory/products/p1", "Inventory"],
    ["/bisupplynet/suppliers", "BiSupplyNet"],
    ["/bisupplynet/orders", "BiSupplyNet"],
    ["/feli/data-access", "What FELI can see"],
    ["/feli/history", "FELI history"],
    ["/settings/team", "Team"],
    ["/settings/profile", "Settings"],
    ["/start-a-business/cac", "Start a Business"],
    ["/onboarding/checklist", "Getting started"],
    ["/projects/p1", "Projects"],
  ];

  it("activeNav picks the most specific item for each sub-page", () => {
    for (const [path, label] of CASES) {
      const hit = activeNav(path);
      const item = NAV_AREAS.flatMap((a) => a.items).find((i) => i.to === hit?.to);
      expect(item?.label, path).toBe(label);
    }
  });

  it.each(CASES)("%s: group open, one item highlighted, every item visible", async (path, label) => {
    fb.handlers["GET /reports/overview"] = () => [500, { message: "x" }];
    renderApp(path);
    const nav = (await screen.findAllByRole("navigation", { name: "Main" }))[0]!;
    const area = NAV_AREAS.find((a) => a.items.some((i) => i.label === label))!;
    await waitFor(() => expect(within(nav).getByRole("button", { name: new RegExp(`^${area.label}`) })).toHaveAttribute("aria-expanded", "true"));
    const group = within(nav).getByRole("list", { name: area.label });
    for (const item of area.items.filter((i) => !i.moreOnly)) {
      const link = within(group).queryByRole("link", { name: new RegExp(`^${item.label}`) });
      if (!link) continue; // hidden for this role or plan (none for an owner)
      expect(link).toBeVisible();
      if (item.label === label) {
        expect(link).toHaveAttribute("aria-current", "page");
      } else {
        expect(link, `${item.label} on ${path}`).not.toHaveAttribute("aria-current");
        expect(link.className, `${item.label} on ${path}`).toMatch(/text-ink-on-brand/);
        expect(link.className).not.toMatch(/text-ink-brand/);
      }
    }
    expect(within(nav).getAllByRole("link").filter((a) => a.getAttribute("aria-current") === "page")).toHaveLength(1);
  });
});
