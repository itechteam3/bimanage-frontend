import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { tokenStore } from "@/lib/auth/tokenStore";
import { serverStatus } from "@/lib/api/serverStatus";
import { browser } from "@/lib/store/api";
import { appliedStore, buyerSession, payingStore, wholesaleCart } from "@/lib/store/wholesale";
import { installFakeBackend, renderApp, type FakeBackend } from "@/test/fakeBackend";

// Wholesale portal (PR 20): trade buyers apply, sign in with an emailed code,
// order within MOQ / case pack / minimum order value, and pay on Paystack.
// Store owners approve, invite and remove buyers, and publish the portal.

const SLUG = "sola";
const BUYER = { id: "b1", businessName: "Northstar Retail Ltd.", contactName: "Ada", email: "buy@northstar.ng", status: "approved" };
const INFO = { storeName: "Elijah Apparel", access: "approval", buyerMessage: "Wholesale access is available to approved business customers.", moq: null, casePack: null, minOrderValue: 700000 };
const SHIRT = { _id: "p1", name: "Classic linen shirt", images: [], category: null, description: "Breathable linen.", moq: 24, casePack: 6, inStock: true };
const priced = { ...SHIRT, pricesHidden: false, unitPrice: 13900, tiers: [{ minQty: 100, unitPrice: 12500 }], fromPrice: 12500 };
const hidden = { ...SHIRT, pricesHidden: true };

let fb: FakeBackend;
const last = (key: string) => [...fb.calls].reverse().find((c) => c.key === key);
const bearer = (h: Record<string, string>) => h.Authorization ?? "";

beforeEach(() => {
  localStorage.clear();
  serverStatus.set("up");
  fb = installFakeBackend();
  // The portal answers from the buyer's own token only.
  fb.handlers[`GET /store/${SLUG}/wholesale`] = (_b, h) => [200, { ...INFO, buyer: bearer(h) === "Bearer buyer-tok" ? BUYER : null }];
  fb.handlers[`GET /store/${SLUG}/wholesale/products`] = (_b, h) => (bearer(h) === "Bearer buyer-tok" ? [200, { approved: true, products: [priced] }] : [200, { approved: false, products: [hidden] }]);
  fb.handlers[`POST /store-orders/${SLUG}/wholesale/quote`] = (body) => {
    const items = body.items as Array<{ productId: string; quantity: number }>;
    const lines = items.map((i) => ({ productId: i.productId, name: SHIRT.name, quantity: i.quantity, cases: i.quantity / 6, unitPrice: 13900, total: 13900 * i.quantity }));
    const subtotal = lines.reduce((s, l) => s + l.total, 0);
    const problems = subtotal < 700000 ? [{ message: "Wholesale orders here start at ₦700,000. Add more to reach the minimum order value.", code: "below_min_value", minOrderValue: 700000 }] : [];
    return [200, { lines, subtotal, deliveryFee: 5000, total: subtotal + 5000, units: lines.reduce((s, l) => s + l.quantity, 0), problems, ok: problems.length === 0 }];
  };
});
afterEach(() => {
  vi.restoreAllMocks();
  tokenStore.clear();
});

describe("wholesale portal: access", () => {
  it("hides prices until approved, and sends an application with field errors from the server", async () => {
    const user = userEvent.setup();
    fb.handlers[`POST /store/${SLUG}/wholesale/apply`] = (body) =>
      String(body.businessName).length < 4 ? [400, { message: "Enter your business name.", field: "businessName" }] : [201, { message: "Thanks. Elijah Apparel will review your application. We'll email you when you can see wholesale prices." }];
    renderApp(`/s/${SLUG}/wholesale`);
    expect(await screen.findByText("Prices shown after buyer approval")).toBeInTheDocument();
    expect(screen.queryByText(/₦13,900/)).toBeNull();
    await user.click(screen.getByRole("link", { name: "Apply for wholesale access" }));

    await user.click(await screen.findByRole("button", { name: "Send application" }));
    expect(screen.getByText("Enter a valid business email address.")).toBeInTheDocument();
    expect(last(`POST /store/${SLUG}/wholesale/apply`)).toBeUndefined();

    await user.type(screen.getByLabelText(/Business name/), "Nor");
    await user.type(screen.getByLabelText(/Business email/), "buy@northstar.ng");
    await user.click(screen.getByRole("button", { name: "Send application" }));
    expect(await screen.findByText("Enter your business name.")).toBeInTheDocument();
    expect(screen.getByLabelText(/Business name/)).toHaveAttribute("aria-invalid", "true");

    await user.type(screen.getByLabelText(/Business name/), "thstar Retail Ltd.");
    await user.type(screen.getByLabelText(/CAC registration number/), "RC 1234567");
    await user.click(screen.getByRole("button", { name: "Send application" }));
    expect(await screen.findByRole("heading", { name: "Buyer approval pending" })).toBeInTheDocument();
    expect(last(`POST /store/${SLUG}/wholesale/apply`)?.body).toEqual({ businessName: "Northstar Retail Ltd.", email: "buy@northstar.ng", cacNumber: "RC 1234567" });
    expect(appliedStore.get(SLUG)).toBe("buy@northstar.ng");
  });

  it("explains an invite-only portal instead of showing the form", async () => {
    fb.handlers[`GET /store/${SLUG}/wholesale`] = () => [200, { ...INFO, access: "invite", buyer: null }];
    renderApp(`/s/${SLUG}/wholesale/apply`);
    expect(await screen.findByRole("heading", { name: "This portal is invite-only" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Send application" })).toBeNull();
  });

  it("signs in with an emailed code, keeps the buyer token separate from the owner's, and shows prices", async () => {
    const user = userEvent.setup();
    tokenStore.set("owner-tok");
    fb.handlers[`POST /store/${SLUG}/wholesale/code`] = () => [200, { message: "If this email is approved for wholesale here, we've sent a 6-digit code. It works for 10 minutes." }];
    fb.handlers[`POST /store/${SLUG}/wholesale/verify`] = (body) =>
      body.code === "123456" ? [200, { token: "buyer-tok", buyer: BUYER, expiresInDays: 7 }] : [400, { message: "That code isn't right. Check the email and try again.", field: "code", code: "wrong" }];
    renderApp(`/s/${SLUG}/wholesale/sign-in`);
    await user.type(await screen.findByLabelText(/Email address/), "buy@northstar.ng");
    await user.click(screen.getByRole("button", { name: "Email me a code" }));
    expect(await screen.findByText(/we've sent a 6-digit code/)).toBeInTheDocument();
    expect(last(`POST /store/${SLUG}/wholesale/code`)?.body).toEqual({ email: "buy@northstar.ng" });

    await user.click(screen.getByLabelText("Digit 1 of 6"));
    await user.keyboard("999999");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText("That code isn't right. Check the email and try again.")).toBeInTheDocument();

    await user.click(screen.getByLabelText("Digit 1 of 6"));
    await user.keyboard("123456");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText("From ₦12,500 / unit")).toBeInTheDocument();
    expect(buyerSession.get(SLUG)).toBe("buyer-tok");
    expect(tokenStore.get()).toBe("owner-tok");
    expect(bearer(last(`GET /store/${SLUG}/wholesale/products`)!.headers)).toBe("Bearer buyer-tok");
    expect(screen.getByText("Approved buyer")).toBeInTheDocument();
    // An approved buyer sees a welcome, not the message for applicants.
    expect(screen.getByText(/you're an approved buyer/i)).toBeInTheDocument();
    expect(screen.queryByText(INFO.buyerMessage)).not.toBeInTheDocument();
  }, 20000);

  it("says when a saved sign-in stopped working (expired or access removed)", async () => {
    buyerSession.set(SLUG, "revoked-tok");
    renderApp(`/s/${SLUG}/wholesale`);
    expect(await screen.findByText(/You've been signed out of the wholesale portal/)).toBeInTheDocument();
    expect(buyerSession.get(SLUG)).toBeNull();
  });

  it("explains a store without an open portal", async () => {
    fb.handlers[`GET /store/${SLUG}/wholesale`] = () => [404, { message: "This store doesn't have a wholesale portal.", code: "no_wholesale" }];
    renderApp(`/s/${SLUG}/wholesale`);
    expect(await screen.findByRole("heading", { name: "This wholesale portal isn't open" })).toBeInTheDocument();
  });
});

describe("wholesale portal: cart and checkout", () => {
  beforeEach(() => buyerSession.set(SLUG, "buyer-tok"));

  it("enforces MOQ, case pack and the minimum order value with friendly messages", async () => {
    const user = userEvent.setup();
    renderApp(`/s/${SLUG}/wholesale`);
    const qty = await screen.findByLabelText("Quantity of Classic linen shirt (units)");
    expect(qty).toHaveValue("24");
    await user.clear(qty);
    await user.type(qty, "20");
    await user.click(screen.getByRole("button", { name: "Add to order" }));
    expect(screen.getByText("Classic linen shirt needs at least 24 units per order.")).toBeInTheDocument();
    await user.clear(qty);
    await user.type(qty, "26");
    await user.click(screen.getByRole("button", { name: "Add to order" }));
    expect(screen.getByText("Classic linen shirt comes in packs of 6. Try 24 or 30 units.")).toBeInTheDocument();
    expect(wholesaleCart.read(SLUG)).toEqual([]);
    await user.clear(qty);
    await user.type(qty, "48");
    await user.click(screen.getByRole("button", { name: "Add to order" }));
    expect(wholesaleCart.read(SLUG)).toEqual([{ productId: "p1", quantity: 48, name: "Classic linen shirt" }]);

    await user.click(screen.getByRole("link", { name: "View order" }));
    expect(await screen.findByText(/Wholesale orders here start at ₦700,000/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Continue to checkout" })).toBeDisabled();
    expect(screen.getByText("₦13,900 / unit · ₦667,200")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "More Classic linen shirt" }));
    expect(await screen.findByText("Minimum quantities and case packs are satisfied.")).toBeInTheDocument();
    expect(last(`POST /store-orders/${SLUG}/wholesale/quote`)?.body).toEqual({ items: [{ productId: "p1", quantity: 54 }] });
    await waitFor(() => expect(screen.getByRole("button", { name: "Continue to checkout" })).toBeEnabled());
    expect(screen.getByText("₦755,600")).toBeInTheDocument();
  }, 20000);

  it("pays on Paystack, and the Paystack return shows the wholesale confirmation", async () => {
    const user = userEvent.setup();
    let assigned = "";
    vi.spyOn(browser, "go").mockImplementation((u: string) => void (assigned = u));
    wholesaleCart.set(SLUG, { productId: "p1", quantity: 54, name: "Classic linen shirt" });
    fb.handlers[`POST /store-orders/${SLUG}/wholesale/checkout`] = (body) =>
      body.deliveryAddress === "Lekki" ? [400, { message: "Enter the delivery address.", field: "deliveryAddress" }] : [201, { order: { trackingNo: "BM-WQ8Q-E9GD", total: 755600, customerEmail: BUYER.email }, authorizationUrl: "https://checkout.paystack.com/abc", reference: "BMS-ref1" }];
    const router = renderApp(`/s/${SLUG}/wholesale/checkout`);
    expect((await screen.findAllByText("Northstar Retail Ltd.")).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Tax/)).toBeNull();
    await waitFor(() => expect(screen.getByRole("button", { name: "Continue to payment" })).toBeEnabled());
    await user.click(screen.getByRole("button", { name: "Continue to payment" }));
    expect(screen.getByText("Enter the delivery address.")).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Delivery address/), "14 Admiralty Way, Lekki Phase 1");
    await user.type(screen.getByLabelText("City"), "Lagos");
    await user.click(screen.getByRole("button", { name: "Continue to payment" }));
    await waitFor(() => expect(assigned).toBe("https://checkout.paystack.com/abc"));
    expect(last(`POST /store-orders/${SLUG}/wholesale/checkout`)?.body).toEqual({ items: [{ productId: "p1", quantity: 54 }], deliveryAddress: "14 Admiralty Way, Lekki Phase 1", city: "Lagos" });
    expect(bearer(last(`POST /store-orders/${SLUG}/wholesale/checkout`)!.headers)).toBe("Bearer buyer-tok");
    expect(payingStore.get(SLUG)).toEqual({ reference: "BMS-ref1", trackingNo: "BM-WQ8Q-E9GD", email: BUYER.email });
    router.dispose();
  }, 20000);

  it("turns the retail Paystack return into the wholesale order confirmation and clears the order", async () => {
    payingStore.set(SLUG, { reference: "BMS-ref1", trackingNo: "BM-WQ8Q-E9GD", email: BUYER.email });
    wholesaleCart.set(SLUG, { productId: "p1", quantity: 54, name: "Classic linen shirt" });
    fb.handlers[`GET /store/${SLUG}`] = () => [200, { _id: "s1", storeName: "Elijah Apparel", storeSlug: SLUG, acceptingOrders: true, paymentsComingSoon: false }];
    fb.handlers["POST /store-orders/verify-payment"] = () => [200, { status: "paid", order: { trackingNo: "BM-WQ8Q-E9GD", status: "payment_confirmed", isPaid: true, customerName: "Ada (Northstar Retail Ltd.)", customerEmail: BUYER.email, deliveryAddress: "14 Admiralty Way", items: [{ productName: "Classic linen shirt", price: 13900, quantity: 54, total: 750600 }], subtotal: 750600, deliveryFee: 5000, total: 755600 } }];
    const router = renderApp(`/s/${SLUG}/payment?reference=BMS-ref1`);
    expect(await screen.findByRole("heading", { name: "Order confirmed" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(`/s/${SLUG}/wholesale/payment`);
    expect(screen.getByText("BM-WQ8Q-E9GD")).toBeInTheDocument();
    expect(screen.getByText("₦755,600")).toBeInTheDocument();
    expect(wholesaleCart.read(SLUG)).toEqual([]);
    expect(payingStore.get(SLUG)).toBeNull();
  });

  it("asks the buyer to sign in again when checkout says they're signed out", async () => {
    const user = userEvent.setup();
    wholesaleCart.set(SLUG, { productId: "p1", quantity: 54, name: "Classic linen shirt" });
    fb.handlers[`POST /store-orders/${SLUG}/wholesale/checkout`] = () => {
      fb.handlers[`GET /store/${SLUG}/wholesale`] = () => [200, { ...INFO, buyer: null }];
      return [401, { message: "Sign in with your approved buyer email to order wholesale.", code: "signed_out" }];
    };
    renderApp(`/s/${SLUG}/wholesale/checkout`);
    await user.type(await screen.findByLabelText(/Delivery address/), "14 Admiralty Way");
    await waitFor(() => expect(screen.getByRole("button", { name: "Continue to payment" })).toBeEnabled());
    await user.click(screen.getByRole("button", { name: "Continue to payment" }));
    expect(await screen.findByRole("heading", { name: "Sign in to see prices and order" })).toBeInTheDocument();
    expect(screen.getByText(/You've been signed out of the wholesale portal/)).toBeInTheDocument();
    expect(buyerSession.get(SLUG)).toBeNull();
    expect(tokenStore.get()).toBeNull();
  });
});

// ── Store owner ───────────────────────────────────────────────────────────

const STORE = { _id: "s1", storeName: "Elijah Apparel", storeSlug: SLUG, storeUrl: "", description: "", category: "fashion", contactEmail: "shop@example.com", deliveryFee: 2500, freeDeliveryAbove: null, template: "basic", status: "published", publicUrl: "", allowedTemplates: ["basic"], canPublish: true };
const CHANNELS = {
  retail: { enabled: true, guestCheckout: true, customerAccounts: false, localPickup: false },
  wholesale: { enabled: true, access: "approval", moq: 24, casePack: 6, minOrderValue: 700000, tiers: [], buyerMessage: "Wholesale access is available.", published: false, publishedAt: null },
};
const OWNER_BUYER = { ...BUYER, status: "pending", phone: "+234 803 000 0000", address: "14 Admiralty Way", cacNumber: "RC 1234567", note: "Monthly restock", source: "applied", reason: null, createdAt: "2026-11-30T09:00:00Z", decidedAt: null, lastSignInAt: null };
const step = (key: string, label: string, done: boolean, detail: string) => ({ key, label, done, detail });

describe("wholesale buyers and publishing (owner)", () => {
  beforeEach(() => {
    tokenStore.set("tok");
    fb.handlers["GET /subscriptions/current"] = () => [200, { plan: "standard", status: "active", features: { store: true, inventory: true } }];
    fb.handlers["GET /store/my-store"] = () => [200, STORE];
    fb.handlers["GET /store/channels"] = () => [200, { channels: CHANNELS, businessChannels: { retail: true, wholesale: true } }];
  });

  it("lists pending buyers, approves one, and invites another (with field errors)", async () => {
    const user = userEvent.setup();
    let status = "pending";
    fb.handlers["GET /store/wholesale/buyers"] = (_b, _h, url) => {
      const want = url.searchParams.get("status");
      const list = [{ ...OWNER_BUYER, status }].filter((b) => !want || b.status === want);
      return [200, { buyers: list, counts: { pending: status === "pending" ? 1 : 0, approved: status === "approved" ? 1 : 0, invited: 0, rejected: 0, revoked: 0 } }];
    };
    fb.handlers["PUT /store/wholesale/buyers/b1/approve"] = () => {
      status = "approved";
      return [200, { buyer: { ...BUYER }, message: "Northstar Retail Ltd. can now see your wholesale prices." }];
    };
    fb.handlers["POST /store/wholesale/buyers/invite"] = (body) =>
      body.email === "taken@shop.ng" ? [409, { message: "Maven Retail is already an approved buyer.", code: "already_approved" }] : [201, { buyer: { id: "b2" }, message: "Invitation sent to new@shop.ng." }];
    renderApp("/store/wholesale/buyers");
    const row = (await screen.findByText("Northstar Retail Ltd.")).closest("li")!;
    expect(within(row).getByText("Monthly restock", { exact: false })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Pending/, selected: true })).toHaveTextContent("(1)");
    await user.click(within(row).getByRole("button", { name: "Approve Northstar Retail Ltd." }));
    expect(await screen.findByText("Northstar Retail Ltd. can now see your wholesale prices.")).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "No applications waiting" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Invite buyer/ }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Send invitation" }));
    expect(within(dialog).getByText("Enter the buyer's email address.")).toBeInTheDocument();
    expect(within(dialog).getByText("Enter the buyer's business name.")).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText(/Buyer's email/), "taken@shop.ng");
    await user.type(within(dialog).getByLabelText(/Business name/), "Maven Retail");
    await user.click(within(dialog).getByRole("button", { name: "Send invitation" }));
    expect(await within(dialog).findByText("Maven Retail is already an approved buyer.")).toBeInTheDocument();
    await user.clear(within(dialog).getByLabelText(/Buyer's email/));
    await user.type(within(dialog).getByLabelText(/Buyer's email/), "new@shop.ng");
    await user.click(within(dialog).getByRole("button", { name: "Send invitation" }));
    expect(await screen.findByText("Invitation sent to new@shop.ng.")).toBeInTheDocument();
    expect(last("POST /store/wholesale/buyers/invite")?.body).toEqual({ email: "new@shop.ng", businessName: "Maven Retail" });
  }, 20000);

  it("removes a buyer's access after confirming", async () => {
    const user = userEvent.setup();
    fb.handlers["GET /store/wholesale/buyers"] = () => [200, { buyers: [{ ...OWNER_BUYER, status: "approved" }], counts: { pending: 0, approved: 1, invited: 0, rejected: 0, revoked: 0 } }];
    fb.handlers["PUT /store/wholesale/buyers/b1/revoke"] = () => [200, { buyer: BUYER, message: "Northstar Retail Ltd. no longer has wholesale access. They've been signed out." }];
    renderApp("/store/wholesale/buyers");
    await user.click(await screen.findByRole("button", { name: "Remove access for Northstar Retail Ltd." }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText(/Private note/), "Stopped trading");
    await user.click(within(dialog).getByRole("button", { name: "Remove access" }));
    expect(await screen.findByText(/no longer has wholesale access/)).toBeInTheDocument();
    expect(last("PUT /store/wholesale/buyers/b1/revoke")?.body).toEqual({ reason: "Stopped trading" });
  });

  it("publishes when every readiness step is done, and explains a failed publish", async () => {
    const user = userEvent.setup();
    let ready = false;
    fb.handlers["GET /store/channels/readiness"] = () => [
      200,
      {
        retail: { published: true, ready: true, steps: [] },
        wholesale: {
          published: false,
          ready,
          steps: [
            step("profile", "Store profile complete", true, "Store name and contact details are set."),
            step("channel", "Wholesale rules configured", true, "Buyer approval, MOQ and tier pricing are set."),
            step("products", "Products assigned to wholesale", ready, ready ? "1 product with a wholesale price." : "Show at least one product in wholesale, with a wholesale price."),
          ],
        },
      },
    ];
    fb.handlers["POST /store/channels/wholesale/publish"] = () => [400, { message: "Show at least one product in wholesale, with a wholesale price.", code: "not_ready" }];
    const router = renderApp("/store/wholesale/publish");
    expect(await screen.findByText("Not ready yet")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Publish wholesale portal" })).toBeDisabled();
    expect(screen.getByRole("heading", { name: "No wholesale products yet" })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /Add products to wholesale/ })[0]).toHaveAttribute("href", "/store/products/channels");
    router.dispose();
    cleanup();

    ready = true;
    renderApp("/store/wholesale/publish");
    const publish = await screen.findByRole("button", { name: "Publish wholesale portal" });
    await waitFor(() => expect(publish).toBeEnabled());
    await user.click(publish);
    expect(await screen.findByRole("heading", { name: "We couldn't publish your wholesale portal" })).toBeInTheDocument();
    expect(screen.getByText(/Fix the step marked in the checklist/)).toBeInTheDocument();

    fb.handlers["POST /store/channels/wholesale/publish"] = () => [200, { channels: CHANNELS, portalUrl: `http://x/s/${SLUG}/wholesale`, message: "Your wholesale portal is live. Approved buyers can now see your wholesale prices and order." }];
    await user.click(screen.getByRole("button", { name: "Publish wholesale portal" }));
    expect(await screen.findByText(/Your wholesale portal is live/)).toBeInTheDocument();
  }, 20000);

  it("links the wholesale settings page to buyers and publishing", async () => {
    renderApp("/store/channels/wholesale");
    expect(await screen.findByRole("link", { name: "Buyers and publishing" })).toHaveAttribute("href", "/store/wholesale/buyers");
  });
});
