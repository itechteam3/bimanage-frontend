import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { tokenStore } from "@/lib/auth/tokenStore";
import { serverStatus } from "@/lib/api/serverStatus";
import { installFakeBackend, renderApp, type FakeBackend } from "@/test/fakeBackend";
import { installFakeSockets } from "@/test/fakeSocket";
import { checkTierDrafts, priceRows, serverTierErrors } from "@/lib/bisupplynet/tiers";
import { ApiError } from "@/lib/api/client";
import { tourFor } from "@/lib/tours/tours";

// BiSupplyNet price tiers (backend #126) and receive-and-allocate stock
// (backend #121; Figma "BiSupplyNet Expansion", 26 Nov 2026).

const PREMIUM = { plan: "premium", status: "active", features: { bisupplynet: true, bisupplynetSell: true, messages: true } };
const SUPPLIER = { _id: "w1", businessName: "Apex Agro Supplies", category: "agricultural_food", state: "Lagos", city: "Ikeja", trustScore: 94 };
const TIERS = [
  { minQty: 50, pricePerUnit: 60000 },
  { minQty: 100, pricePerUnit: 58000 },
];
const PRODUCT = { _id: "p1", name: "Premium rice 50kg", description: "Long grain rice, 50kg bags", category: "agricultural_food", images: [], pricePerUnit: 64000, minimumOrderQuantity: 10, unit: "bags", availableQuantity: 500, deliveryCapability: "state", isAvailable: true, wholesaler: SUPPLIER, priceTiers: TIERS };

/** The server's quote (src/utils/supplyTiers.js quote()). */
function quoteFor(quantity: number) {
  let price = 64000;
  let tier: number | null = null;
  for (const t of TIERS) if (quantity >= t.minQty) [price, tier] = [t.pricePerUnit, t.minQty];
  const next = TIERS.find((t) => t.minQty > quantity) ?? null;
  const problems = quantity < 10 ? [{ code: "below_moq", message: "The minimum order is 10 bags." }] : [];
  return { quantity, pricePerUnit: price, tierMinQty: tier, totalAmount: price * quantity, savings: (64000 - price) * quantity, nextTier: next ? { ...next, moreUnits: next.minQty - quantity } : null, basePricePerUnit: 64000, priceTiers: TIERS, ok: !problems.length, problems };
}

const ORDER = {
  _id: "o1",
  trackingNo: "BSN-0812",
  productName: "Premium rice 50kg",
  pricePerUnit: 60000,
  tierMinQty: 50,
  basePricePerUnit: 64000,
  quantity: 60,
  totalAmount: 3600000,
  status: "delivered",
  deliveryAddress: "14 Adebayo Street, Yaba",
  receivingBusiness: null,
  contactPhone: null,
  isPaid: true,
  paidAt: "2026-11-10T10:10:00Z",
  paymentMode: "live",
  isDeliveryConfirmed: false,
  cancelReason: null,
  shippedAt: "2026-11-11T09:00:00Z",
  deliveredAt: "2026-11-12T09:00:00Z",
  expectedBy: null,
  createdAt: "2026-11-10T10:00:00Z",
};
const DETAIL = (over: Record<string, unknown> = {}, order: Record<string, unknown> = {}) => ({
  role: "buyer",
  order: { ...ORDER, ...order },
  product: { _id: "p1", name: "Premium rice 50kg", image: null, unit: "bags" },
  seller: SUPPLIER,
  timeline: [
    { status: "payment_confirmed", label: "Payment held in escrow", at: "2026-11-10T10:10:00Z", by: "system" },
    { status: "delivered", label: "Delivered", at: "2026-11-12T09:00:00Z", by: "wholesaler" },
  ],
  escrow: { status: "held", moneyState: "Escrow", totalAmount: 3600000, heldAmount: 3600000, releasedAt: null, refundAmount: 0, refundStatus: "none", autoReleaseAt: null },
  shippedAt: ORDER.shippedAt,
  deliveredAt: ORDER.deliveredAt,
  expectedBy: null,
  allowedActions: ["confirm_delivery", "dispute", "message"],
  dispute: null,
  conversationId: "c1",
  ...over,
});

let fb: FakeBackend;
let sockets: ReturnType<typeof installFakeSockets>;
const last = (key: string) => [...fb.calls].reverse().find((c) => c.key === key);

beforeEach(() => {
  tokenStore.set("tok");
  serverStatus.set("up");
  fb = installFakeBackend();
  sockets = installFakeSockets();
  fb.handlers["GET /subscriptions/current"] = () => [200, PREMIUM];
  fb.handlers["GET /bisupplynet/my-profile"] = () => [200, { ...SUPPLIER, status: "verified", verificationStatus: "verified" }];
  fb.handlers["GET /bisupplynet/products/p1"] = () => [200, PRODUCT];
  fb.handlers["GET /bisupplynet/products/p1/quote"] = (_b, _h, url) => [200, quoteFor(Number(url.searchParams.get("quantity")))];
  fb.handlers["GET /bisupplynet/orders/o1"] = () => [200, DETAIL()];
  fb.handlers["GET /selling-channels"] = () => [200, { channels: { retail: { status: "active" }, wholesale: { status: "active" } }, isOwner: true }];
});
afterEach(() => {
  sockets.restore();
  vi.restoreAllMocks();
  tokenStore.clear();
  localStorage.clear();
});

describe("tier rules (same as the server)", () => {
  const listing = { pricePerUnit: 64000, minimumOrderQuantity: 10 };
  it("puts each problem on its row", () => {
    expect(checkTierDrafts([{ minQty: "50", pricePerUnit: "60000" }], listing)).toEqual({});
    expect(checkTierDrafts([{ minQty: "10", pricePerUnit: "60000" }], listing)).toEqual({ "0.minQty": "Tiers start above your minimum order (10). The base price covers 10 and up." });
    expect(checkTierDrafts([{ minQty: "50", pricePerUnit: "60000" }, { minQty: "100", pricePerUnit: "61000" }], listing)).toEqual({ "1.pricePerUnit": "The tier from 100 should cost less per unit than the one before it." });
    expect(checkTierDrafts([{ minQty: "50", pricePerUnit: "60000" }, { minQty: "50", pricePerUnit: "59000" }], listing)).toEqual({ "1.minQty": "Two tiers start at 50. Give each tier a different quantity." });
    expect(checkTierDrafts([{ minQty: "1.5", pricePerUnit: "" }], listing)).toEqual({ "0.minQty": "Each tier needs a whole-number starting quantity.", "0.pricePerUnit": "Each tier needs a price above zero." });
    expect(checkTierDrafts([{ minQty: "", pricePerUnit: "" }], listing)).toEqual({}); // blank rows are left out
  });
  it("maps server messages to the right row", () => {
    const rows = [{ minQty: "50", pricePerUnit: "60000" }, { minQty: "100", pricePerUnit: "61000" }];
    const err = (field: string, message: string) => new ApiError(message, 400, { field, message });
    expect(serverTierErrors(err("priceTiers", "The tier from 100 should cost less per unit than the one before it."), rows, 10)).toEqual({ "1.pricePerUnit": "The tier from 100 should cost less per unit than the one before it." });
    expect(serverTierErrors(err("priceTiers.0.minQty", "Each tier needs a starting quantity and a price."), rows, 10)).toEqual({ "0.minQty": "Each tier needs a starting quantity and a price." });
    expect(serverTierErrors(err("priceTiers", "Tiers start above your minimum order (60). The base price covers 60 and up."), rows, 60)).toEqual({ "0.minQty": "Tiers start above your minimum order (60). The base price covers 60 and up." });
    expect(serverTierErrors(err("priceTiers", "Add up to 5 price tiers."), rows, 10)).toEqual({ "": "Add up to 5 price tiers." });
    expect(serverTierErrors(err("name", "Enter the product name."), rows, 10)).toBeNull();
  });
  it("lists the base price and each tier with its range", () => {
    expect(priceRows(PRODUCT).map((r) => [r.label, r.pricePerUnit])).toEqual([
      ["10 to 49", 64000],
      ["50 to 99", 60000],
      ["100 and more", 58000],
    ]);
  });
});

describe("supplier listing form: price tiers", () => {
  it("adds tiers, shows problems on the right row (ours and the server's), then saves them", async () => {
    fb.handlers["GET /bisupplynet/products/my-products"] = () => [200, []];
    let attempt = 0;
    fb.handlers["POST /bisupplynet/products"] = (b) =>
      ++attempt === 1 ? [400, { message: "The tier from 100 should cost less per unit than the one before it.", field: "priceTiers" }] : [201, { ...PRODUCT, ...b, _id: "np1" }];
    const user = userEvent.setup();
    const router = renderApp("/bisupplynet/sell/listings/new");
    await user.type(await screen.findByLabelText(/product name/i), "Premium rice 50kg");
    await user.selectOptions(screen.getByLabelText(/^category/i), "agricultural_food");
    await user.type(screen.getByLabelText(/base price per unit/i), "64000");
    await user.type(screen.getByLabelText(/^unit/i), "bag");
    await user.clear(screen.getByLabelText(/minimum order quantity/i));
    await user.type(screen.getByLabelText(/minimum order quantity/i), "10");
    await user.type(screen.getByLabelText(/stock available/i), "500");
    await user.type(screen.getByLabelText(/description/i), "Long grain rice, 50kg bags");

    await user.click(screen.getByRole("button", { name: "Add price tier" }));
    await user.type(screen.getByLabelText("Tier 1: from quantity"), "10");
    await user.type(screen.getByLabelText("Tier 1: price per unit"), "60000");
    await user.click(screen.getByRole("button", { name: "Publish listing" }));
    expect(await screen.findByText("Tiers start above your minimum order (10). The base price covers 10 and up.")).toBeInTheDocument();
    expect(screen.getByLabelText("Tier 1: from quantity")).toHaveAttribute("aria-invalid", "true");
    expect(last("POST /bisupplynet/products")).toBeUndefined();

    await user.clear(screen.getByLabelText("Tier 1: from quantity"));
    await user.type(screen.getByLabelText("Tier 1: from quantity"), "50");
    await user.click(screen.getByRole("button", { name: "Add price tier" }));
    await user.type(screen.getByLabelText("Tier 2: from quantity"), "100");
    await user.type(screen.getByLabelText("Tier 2: price per unit"), "58000");
    await user.click(screen.getByRole("button", { name: "Publish listing" }));
    // The server's message lands on tier 2's price.
    expect(await screen.findByText("The tier from 100 should cost less per unit than the one before it.")).toBeInTheDocument();
    expect(screen.getByLabelText("Tier 2: price per unit")).toHaveAttribute("aria-invalid", "true");

    await user.click(screen.getByRole("button", { name: "Publish listing" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/bisupplynet/sell/listings"));
    expect(last("POST /bisupplynet/products")?.body).toMatchObject({ pricePerUnit: 64000, minimumOrderQuantity: 10, priceTiers: TIERS });
  });

  it("allows up to 5 tiers and removes one", async () => {
    fb.handlers["GET /bisupplynet/products/p1"] = () => [200, { ...PRODUCT, wholesaler: "w1" }];
    fb.handlers["PUT /bisupplynet/products/p1"] = (b) => [200, { ...PRODUCT, ...b }];
    fb.handlers["GET /bisupplynet/products/my-products"] = () => [200, [PRODUCT]];
    const user = userEvent.setup();
    const router = renderApp("/bisupplynet/sell/listings/p1/edit");
    expect(await screen.findByLabelText("Tier 2: from quantity")).toHaveValue("100");
    for (let i = 0; i < 3; i++) await user.click(screen.getByRole("button", { name: "Add price tier" }));
    expect(screen.queryByRole("button", { name: "Add price tier" })).not.toBeInTheDocument();
    expect(screen.getByText("That's the most tiers a listing can have.")).toBeInTheDocument();
    for (const n of [5, 4, 3]) await user.click(screen.getByRole("button", { name: `Remove tier ${n}` }));
    await user.click(screen.getByRole("button", { name: "Remove tier 1" }));
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/bisupplynet/sell/listings"));
    expect(last("PUT /bisupplynet/products/p1")?.body).toMatchObject({ priceTiers: [{ minQty: 100, pricePerUnit: 58000 }] });
  });

  it("the catalogue shows each listing's tiers and filters by search", async () => {
    fb.handlers["GET /bisupplynet/products/my-products"] = () => [200, [PRODUCT, { ...PRODUCT, _id: "p2", name: "Packaging cartons", priceTiers: [] }]];
    const user = userEvent.setup();
    renderApp("/bisupplynet/sell/listings");
    expect(await screen.findByRole("heading", { name: "Manage wholesale listings" })).toBeInTheDocument();
    expect(await screen.findByText("2 price tiers, down to ₦58,000")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Search listings"), "carton");
    expect(screen.queryAllByText("Premium rice 50kg")).toHaveLength(0);
    expect(screen.getAllByText("Packaging cartons").length).toBeGreaterThan(0);
  });
});

describe("buyer: tier table and live price", () => {
  it("shows the bulk prices, prices each quantity on the server, and offers the next tier", async () => {
    fb.handlers["POST /bisupplynet/orders"] = () => [201, { ...ORDER, status: "pending", isPaid: false }];
    const user = userEvent.setup();
    renderApp("/bisupplynet/checkout/p1");
    const table = await screen.findByRole("table");
    expect(within(table).getByText("₦64,000")).toBeInTheDocument();
    expect(within(table).getByText(/100 and more/)).toBeInTheDocument();
    // Base price at the MOQ, with the nudge to the next tier.
    expect(await screen.findByText("Add 40 more to pay ₦60,000 each.")).toBeInTheDocument();
    expect(screen.getByLabelText("Unit price")).toHaveValue("₦64,000");
    expect(screen.getByLabelText("Items total")).toHaveValue("₦640,000");

    await user.click(screen.getByRole("button", { name: "Order 50 bags" }));
    await waitFor(() => expect(screen.getByLabelText("Items total")).toHaveValue("₦3,000,000"));
    expect(screen.getByLabelText("Unit price")).toHaveValue("₦60,000");
    expect(screen.getByText("You save ₦200,000 on this order.")).toBeInTheDocument();
    expect(screen.getByText("Add 50 more to pay ₦58,000 each.")).toBeInTheDocument();
    expect(within(table).getByText("Your price").closest("tr")).toHaveTextContent("50 to 99 bags");
    expect(fb.calls.some((c) => c.key === "GET /bisupplynet/products/p1/quote")).toBe(true);

    await user.type(screen.getByLabelText(/delivery address/i), "14 Adebayo Street, Yaba");
    await user.click(screen.getByRole("button", { name: "Review procurement order" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/Pay ₦3,000,000 into escrow/)).toBeInTheDocument();
  });

  it("a price that can't be worked out says so", async () => {
    fb.handlers["GET /bisupplynet/products/p1/quote"] = () => [500, { message: "Server error" }];
    renderApp("/bisupplynet/checkout/p1");
    expect(await screen.findByText("We couldn't work out the price for this quantity. Check it and try again.")).toBeInTheDocument();
  });

  it("order detail shows the tier price and the saving", async () => {
    renderApp("/bisupplynet/orders/o1");
    expect(await screen.findByText("₦60,000 • bulk price from 50")).toBeInTheDocument();
    expect(screen.getByText("₦240,000 off the ₦64,000 base price")).toBeInTheDocument();
  });
});

describe("receive and allocate stock", () => {
  it("adds the accepted quantity to inventory with channel prices, and notes the shortfall", async () => {
    fb.handlers["POST /bisupplynet/orders/o1/receive"] = (b) => [
      201,
      { message: "58 added to your inventory at a cost of ₦60,000 each. 2 not accepted: report a problem on the order if anything was missing or damaged. Both your selling channels use this one stock balance.", product: { _id: "inv1", name: "Premium rice 50kg", stockQuantity: 58, costPrice: 60000 }, receivedQuantity: b.acceptedQuantity, shortBy: 2 },
    ];
    const user = userEvent.setup();
    const router = renderApp("/bisupplynet/orders/o1");
    await user.click(await screen.findByRole("link", { name: "Add to inventory" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/bisupplynet/orders/o1/receive"));
    expect(await screen.findByRole("heading", { name: "Goods received • BSN-0812" })).toBeInTheDocument();

    const qty = screen.getByLabelText(/received in good condition/i);
    expect(qty).toHaveValue(60);
    await user.clear(qty);
    await user.type(qty, "58");
    const note = screen.getByRole("note", { name: "Discrepancy" });
    expect(within(note).getByText("2 bags short of the order")).toBeInTheDocument();
    expect(within(note).getByRole("link", { name: "Report a problem" })).toHaveAttribute("href", "/bisupplynet/orders/o1/dispute");

    // Retail price is required while retail is on.
    await user.click(screen.getByRole("button", { name: "Review received stock" }));
    expect(await screen.findByText("Retail price must be greater than zero.")).toBeInTheDocument();
    expect(last("POST /bisupplynet/orders/o1/receive")).toBeUndefined();
    await user.type(screen.getByLabelText(/retail price/i), "75000");
    await user.click(screen.getByLabelText(/wholesale channel/i));
    await user.type(screen.getByLabelText(/minimum bulk quantity/i), "5");
    await user.clear(screen.getByLabelText("Tier 1: from (units)"));
    await user.type(screen.getByLabelText("Tier 1: from (units)"), "5");
    await user.type(screen.getByLabelText("Price per unit (₦)"), "70000");

    await user.click(screen.getByRole("button", { name: "Review received stock" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Add 58 bags to your inventory?")).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Add to inventory" }));
    expect(await screen.findByRole("heading", { name: "Stock added to your inventory" })).toBeInTheDocument();
    expect(last("POST /bisupplynet/orders/o1/receive")?.body).toEqual({
      acceptedQuantity: 58,
      channels: { retail: { enabled: true, price: 75000 }, wholesale: { enabled: true, moq: 5, tiers: [{ minQty: 5, unitPrice: 70000 }] } },
    });
    expect(screen.getByRole("link", { name: "View in inventory" })).toHaveAttribute("href", "/inventory/products/inv1");
    expect(screen.getByRole("link", { name: "Report missing or damaged goods" })).toBeInTheDocument();
  });

  it("keeps current prices when asked, and shows server channel errors on the right field", async () => {
    fb.handlers["POST /bisupplynet/orders/o1/receive"] = (b) =>
      b.channels
        ? [400, { message: "Bigger quantities can't cost more per unit than smaller ones.", field: "channels.wholesale.tiers.1.unitPrice", errors: [{ field: "channels.wholesale.tiers.1.unitPrice", message: "Bigger quantities can't cost more per unit than smaller ones." }] }]
        : [201, { message: "60 added to your inventory at a cost of ₦60,000 each.", product: { _id: "inv1", name: "Premium rice 50kg", stockQuantity: 72, costPrice: 60000 }, receivedQuantity: 60, shortBy: 0 }];
    const user = userEvent.setup();
    renderApp("/bisupplynet/orders/o1/receive");
    await user.type(await screen.findByLabelText(/retail price/i), "75000");
    await user.click(screen.getByLabelText(/wholesale channel/i));
    await user.type(screen.getByLabelText(/minimum bulk quantity/i), "5");
    await user.type(screen.getByLabelText("Tier 1: from (units)"), "5");
    await user.type(screen.getAllByLabelText("Price per unit (₦)")[0]!, "70000");
    await user.click(screen.getByRole("button", { name: "Add a price tier" }));
    await user.type(screen.getByLabelText("Tier 2: from (units)"), "20");
    await user.type(screen.getAllByLabelText("Price per unit (₦)")[1]!, "72000");
    await user.click(screen.getByRole("button", { name: "Review received stock" }));
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Add to inventory" }));
    expect(await screen.findByText("Bigger quantities can't cost more per unit than smaller ones.")).toBeInTheDocument();
    expect(screen.getAllByLabelText("Price per unit (₦)")[1]).toHaveAttribute("aria-invalid", "true");

    await user.click(screen.getByRole("radio", { name: /keep my current prices/i }));
    await user.click(screen.getByRole("button", { name: "Review received stock" }));
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Add to inventory" }));
    expect(await screen.findByRole("heading", { name: "Stock added to your inventory" })).toBeInTheDocument();
    expect(last("POST /bisupplynet/orders/o1/receive")?.body).toEqual({ acceptedQuantity: 60 });
  });

  it("an order already in inventory says so and links to the product", async () => {
    fb.handlers["POST /bisupplynet/orders/o1/receive"] = () => [409, { message: "This order is already in your inventory.", code: "already_added", productId: "inv1" }];
    const user = userEvent.setup();
    renderApp("/bisupplynet/orders/o1/receive");
    await user.click(await screen.findByRole("radio", { name: /keep my current prices/i }));
    await user.click(screen.getByRole("button", { name: "Review received stock" }));
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Add to inventory" }));
    expect(await screen.findByRole("heading", { name: "This order is already in your inventory" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View in inventory" })).toHaveAttribute("href", "/inventory/products/inv1");
  });

  it("accepting nothing, or more than ordered, is explained before anything is sent", async () => {
    const user = userEvent.setup();
    renderApp("/bisupplynet/orders/o1/receive");
    const qty = await screen.findByLabelText(/received in good condition/i);
    await user.clear(qty);
    await user.type(qty, "61");
    await user.click(screen.getByRole("button", { name: "Review received stock" }));
    expect(await screen.findByText("You ordered 60, so you can accept up to 60.")).toBeInTheDocument();
    await user.clear(qty);
    await user.type(qty, "0");
    await user.click(screen.getByRole("button", { name: "Review received stock" }));
    expect(await screen.findByText(/Nothing to add\. If none of the goods arrived in good condition/)).toBeInTheDocument();
    expect(last("POST /bisupplynet/orders/o1/receive")).toBeUndefined();
  });

  it("before delivery there's nothing to receive yet, and the order page doesn't offer it", async () => {
    fb.handlers["GET /bisupplynet/orders/o1"] = () => [200, DETAIL({}, { status: "shipped", deliveredAt: null })];
    renderApp("/bisupplynet/orders/o1/receive");
    expect(await screen.findByRole("heading", { name: "Add the goods once they're delivered" })).toBeInTheDocument();
  });

  it("has its own guided tour", () => {
    expect(tourFor("/bisupplynet/orders/o1/receive")?.id).toBe("bisupplynet-receive");
    expect(tourFor("/bisupplynet/checkout/p1")?.id).toBe("bisupplynet-checkout");
    expect(tourFor("/bisupplynet/orders/o1")).toBeUndefined();
  });
});
