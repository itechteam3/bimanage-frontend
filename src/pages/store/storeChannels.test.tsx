import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { tokenStore } from "@/lib/auth/tokenStore";
import { serverStatus } from "@/lib/api/serverStatus";
import { installFakeBackend, renderApp, type FakeBackend } from "@/test/fakeBackend";

// Store channels (Figma 26 Nov: store channel setup, retail and wholesale
// storefront settings, product channel visibility, channel-specific details).

const STORE = { _id: "s1", storeName: "Elijah Apparel", storeSlug: "elijahapparel", storeUrl: "", description: "Linen shirts", category: "fashion", contactEmail: "shop@example.com", deliveryFee: 2500, freeDeliveryAbove: null, template: "basic", status: "draft", publicUrl: "", allowedTemplates: ["basic"], canPublish: true };
const CHANNELS = {
  retail: { enabled: true, guestCheckout: true, customerAccounts: false, localPickup: false },
  wholesale: { enabled: false, access: "approval", moq: null, casePack: null, minOrderValue: null, tiers: [], buyerMessage: "Wholesale access is available to approved business customers.", published: false, publishedAt: null },
};
const chan = (retail: boolean, wholesale: boolean, w = {}) => ({ retail: { visible: retail }, wholesale: { visible: wholesale, unitPrice: wholesale ? 29000 : null, moq: null, casePack: null, tiers: [], description: null, ...w } });
const SHIRT = { _id: "p1", name: "Classic linen shirt", sku: "SKU-CLS-001", price: 48000, images: [], category: "fashion_men", stockQuantity: 84, isAvailable: true, totalSold: 0, totalViews: 0, createdAt: "2026-11-12T09:00:00Z", channels: chan(true, true) };
const TOTE = { ...SHIRT, _id: "p2", name: "Everyday canvas tote", sku: "SKU-TOT-014", stockQuantity: 210, channels: chan(true, false) };

let fb: FakeBackend;
let channels: typeof CHANNELS;
beforeEach(() => {
  localStorage.clear();
  tokenStore.set("tok");
  serverStatus.set("up");
  fb = installFakeBackend();
  channels = JSON.parse(JSON.stringify(CHANNELS));
  fb.handlers["GET /subscriptions/current"] = () => [200, { plan: "standard", status: "active", features: { store: true, inventory: true } }];
  fb.handlers["GET /store/my-store"] = () => [200, STORE];
  fb.handlers["GET /store/products"] = () => [200, [SHIRT, TOTE]];
  fb.handlers["GET /store/channels"] = () => [200, { channels, businessChannels: { retail: true, wholesale: true } }];
});
afterEach(() => {
  vi.restoreAllMocks();
  tokenStore.clear();
});
const last = (key: string) => [...fb.calls].reverse().find((c) => c.key === key);

describe("store channel setup", () => {
  it("saves retail + wholesale and continues to the wholesale settings", async () => {
    const user = userEvent.setup();
    fb.handlers["PUT /store/channels"] = () => [200, { channels: { ...channels, wholesale: { ...channels.wholesale, enabled: true } }, message: "Store channel settings saved." }];
    renderApp("/store/channels");
    await user.click(await screen.findByRole("radio", { name: /Retail \+ wholesale/ }));
    await user.click(screen.getByRole("button", { name: "Save & continue" }));
    await waitFor(() => expect(last("PUT /store/channels")?.body).toEqual({ retail: { enabled: true }, wholesale: { enabled: true } }));
    expect(await screen.findByRole("heading", { name: "Wholesale storefront settings" })).toBeInTheDocument();
  });

  it("explains when the business channel is off, with a link to selling channels", async () => {
    const user = userEvent.setup();
    fb.handlers["PUT /store/channels"] = () => [409, { message: "Switch wholesale on in Settings → Selling channels first, then turn on your wholesale portal.", code: "business_channel_off", channel: "wholesale" }];
    renderApp("/store/channels");
    await user.click(await screen.findByRole("radio", { name: /Wholesale portal/ }));
    await user.click(screen.getByRole("button", { name: "Save & continue" }));
    const alert = await screen.findByText(/Switch wholesale on in Settings/);
    expect(alert).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open selling channels" })).toHaveAttribute("href", "/settings/channels");
  });
});

describe("wholesale storefront settings", () => {
  it("saves access, minimums and tiers, and shows server field errors on the right tier", async () => {
    const user = userEvent.setup();
    channels.wholesale.enabled = true;
    fb.handlers["PUT /store/channels"] = (body) => {
      const w = (body as { wholesale: { tiers: Array<{ unitPrice: number }> } }).wholesale;
      if ((w.tiers[1]?.unitPrice ?? 0) > (w.tiers[0]?.unitPrice ?? Infinity)) return [400, { message: "Bigger quantities can't cost more per unit than smaller ones.", field: "wholesale.tiers.1.unitPrice", errors: [{ field: "wholesale.tiers.1.unitPrice", message: "Bigger quantities can't cost more per unit than smaller ones." }] }];
      channels.wholesale = { ...channels.wholesale, ...(body as { wholesale: typeof channels.wholesale }).wholesale };
      return [200, { channels, message: "Store channel settings saved." }];
    };
    renderApp("/store/channels/wholesale");
    await user.click(await screen.findByRole("radio", { name: /Invite-only/ }));
    await user.type(screen.getByLabelText("Minimum order quantity"), "24");
    await user.type(screen.getByLabelText("Case pack"), "6");
    await user.click(screen.getByRole("button", { name: /Add tier/ }));
    await user.type(screen.getByLabelText("Tier 1: from quantity"), "100");
    await user.type(screen.getByLabelText("Tier 1: unit price"), "29,000");
    await user.click(screen.getByRole("button", { name: /Add tier/ }));
    await user.type(screen.getByLabelText("Tier 2: from quantity"), "250");
    await user.type(screen.getByLabelText("Tier 2: unit price"), "30000");
    await user.click(screen.getByRole("button", { name: "Save settings" }));
    expect(await screen.findByText("Bigger quantities can't cost more per unit than smaller ones.")).toBeInTheDocument();
    expect(screen.getByLabelText("Tier 2: unit price")).toHaveAttribute("aria-invalid", "true");

    await user.clear(screen.getByLabelText("Tier 2: unit price"));
    await user.type(screen.getByLabelText("Tier 2: unit price"), "26000");
    await user.click(screen.getByRole("button", { name: "Save settings" }));
    await waitFor(() =>
      expect(last("PUT /store/channels")?.body).toMatchObject({ wholesale: { enabled: true, access: "invite", moq: 24, casePack: 6, tiers: [{ minQty: 100, unitPrice: 29000 }, { minQty: 250, unitPrice: 26000 }] } })
    );
    expect(await screen.findByText("Wholesale settings saved.")).toBeInTheDocument();
  }, 20000);
});

describe("product channel visibility", () => {
  it("filters, toggles one product and bulk-edits several", async () => {
    const user = userEvent.setup();
    channels.wholesale.enabled = true;
    fb.handlers["PUT /store/products/channels/bulk"] = () => [200, { updated: 1, skipped: [], message: "1 product updated." }];
    renderApp("/store/products/channels");
    expect(await screen.findByText("Showing 2 of 2 products · Changes save to the shared catalogue.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "wholesale", pressed: false }));
    expect(screen.queryByText("Everyday canvas tote")).toBeNull();
    await user.click(screen.getByRole("button", { name: "All" }));

    const tote = screen.getByText("Everyday canvas tote").closest("li")!;
    await user.click(within(tote).getByRole("button", { name: "Wholesale off" }));
    await waitFor(() => expect(last("PUT /store/products/channels/bulk")?.body).toEqual({ ids: ["p2"], wholesale: true }));
    expect(await screen.findByText("1 product updated.")).toBeInTheDocument();

    await user.click(screen.getByRole("checkbox", { name: "Select Classic linen shirt" }));
    await user.click(screen.getByRole("checkbox", { name: "Select Everyday canvas tote" }));
    await user.click(screen.getByRole("button", { name: "Hide from retail" }));
    await waitFor(() => expect(last("PUT /store/products/channels/bulk")?.body).toEqual({ ids: ["p1", "p2"], retail: false }));
  });
});

describe("channel-specific product details", () => {
  it("saves wholesale price, minimums and description; the preview follows the form", async () => {
    const user = userEvent.setup();
    channels.wholesale.enabled = true;
    fb.handlers["PUT /store/products/p1/channels"] = () => [200, { channels: SHIRT.channels, message: "Product channel details saved." }];
    renderApp("/store/products/p1/channels");
    expect(await screen.findByRole("tab", { name: "Wholesale details", selected: true })).toBeInTheDocument();
    const price = screen.getByLabelText("Wholesale unit price (₦)");
    await user.clear(price);
    await user.type(price, "27500");
    await user.type(screen.getByLabelText("Minimum order quantity"), "24");
    await user.type(screen.getByLabelText("Case pack"), "6");
    await user.type(screen.getByLabelText("Wholesale description"), "Available in case packs.");
    expect(screen.getByText("₦27,500")).toBeInTheDocument();
    expect(screen.getByText(/Retail customers continue to see the ₦48,000 price/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Save product details" }));
    await waitFor(() =>
      expect(last("PUT /store/products/p1/channels")?.body).toEqual({ retail: { visible: true }, wholesale: { visible: true, unitPrice: 27500, moq: 24, casePack: 6, tiers: [], description: "Available in case packs." } })
    );
    expect(await screen.findByText("Product channel details saved.")).toBeInTheDocument();
  });

  it("jumps to the tab with the problem", async () => {
    const user = userEvent.setup();
    fb.handlers["PUT /store/products/p1/channels"] = () => [400, { message: "Turn on the retail storefront in your store settings first.", field: "retail.visible", errors: [{ field: "retail.visible", message: "Turn on the retail storefront in your store settings first." }] }];
    channels.wholesale.enabled = true;
    renderApp("/store/products/p1/channels");
    await user.click(await screen.findByRole("button", { name: "Save product details" }));
    expect(await screen.findByRole("tab", { name: "Retail details", selected: true })).toBeInTheDocument();
    expect(screen.getByText("Turn on the retail storefront in your store settings first.")).toBeInTheDocument();
  });
});

describe("retail storefront settings", () => {
  it("saves the profile and a flat delivery fee; guest checkout is explained, not a fake toggle", async () => {
    const user = userEvent.setup();
    fb.handlers["PUT /store/my-store"] = () => [200, STORE];
    renderApp("/store/channels/retail");
    const fee = await screen.findByLabelText("Delivery fee (₦)");
    await user.clear(fee);
    await user.type(fee, "3,000");
    expect(screen.getByText(/Guest checkout is always on/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Save retail settings" }));
    await waitFor(() => expect(last("PUT /store/my-store")?.body).toEqual({ storeName: "Elijah Apparel", contactEmail: "shop@example.com", deliveryFee: 3000 }));
    expect(last("PUT /store/channels")).toBeUndefined();
  });
});
