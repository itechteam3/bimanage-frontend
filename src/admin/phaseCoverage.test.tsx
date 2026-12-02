import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { tokenStore } from "@/lib/auth/tokenStore";
import { serverStatus } from "@/lib/api/serverStatus";
import { installFakeBackend, renderApp, type FakeBackend } from "@/test/fakeBackend";
import { installFakeSockets } from "@/test/fakeSocket";
import { adminSession, adminStep } from "./lib/session";
import type { AdminMe, Capability } from "./lib/types";

// The admin area covers the newer phases (2026-12-01): selling channels,
// wholesale buyers, BiSupplyNet price tiers, ticket ratings and timeline,
// FELI history, the new overview queues and reply attachments.

let fb: FakeBackend;
let sockets: ReturnType<typeof installFakeSockets>;
const last = (key: string) => [...fb.calls].reverse().find((c) => c.key === key);
const CAN: Record<string, Capability[]> = {
  support: ["stats.read", "users.read", "orders.read", "disputes.read", "support.manage", "faqs.manage", "reviews.moderate", "feli.knowledge"],
  finance: ["stats.read", "users.read", "plans.assign", "orders.read", "disputes.read", "money.manage", "payments.read"],
  reviewer: ["stats.read", "suppliers.review"],
};
const me = (role: keyof typeof CAN): AdminMe => ({ _id: `a-${role}`, name: `Ada ${role}`, email: `${role}@bitechteam.test`, role: role as AdminMe["role"], roleLabel: role, isActive: true, twoFactorEnabled: true, lastLogin: null, can: CAN[role]! });
const OVERVIEW = {
  period: { range: "30d", from: "2026-11-01", to: "2026-11-30", days: 30, timezone: "Africa/Lagos" },
  users: { total: 120, verified: 100, suspended: 2, closing: 0, new: 14, newChange: 40 },
  businesses: { freemium: 90, standard: 10, premium: 12, trial: 8, startupPackage: 0 },
  queues: { openTickets: 7, overdueTickets: 2, openDisputes: 1, suppliersToReview: 3, failedRefunds: 0, domainsToAdd: 1, ticketsAwaitingTeam: 5, lowRatingsThisWeek: 2, serviceRequestsOpen: 4, serviceRequestsOverdue: 1 },
  feli: { today: { messages: 0, totalTokens: 0, peakTokensPerMinute: 0, rateLimited: 0, busyReplies: 0 } },
  series: [],
};
function signedInAs(role: keyof typeof CAN) {
  adminSession.set();
  fb.handlers["GET /admin/me"] = () => [200, me(role)];
  fb.handlers["GET /admin/overview"] = () => [200, OVERVIEW];
}
const USER = {
  user: { _id: "u9", name: "Bola", email: "bola@x.com", isVerified: true, isSuspended: false },
  businessProfile: { businessName: "Bola Stores" },
  wholesalerProfile: null,
  stats: { totalOrders: 3, totalProducts: 9 },
  plan: null,
  store: { storeName: "Bola Stores", storeSlug: "bola", isPublished: true, url: "bola.bimanage.com" },
  memberOf: null,
  team: [],
  tickets: [],
  history: [],
  suspension: null,
  sellingChannels: {
    retail: { status: "active", activatedAt: "2026-10-01T09:00:00Z", pausedAt: null },
    wholesale: { status: "paused", activatedAt: "2026-11-01T09:00:00Z", pausedAt: "2026-11-20T09:00:00Z" },
    mode: "retail",
    chosen: true,
    derived: false,
    chosenAt: "2026-10-01T09:00:00Z",
    migratedAt: null,
    history: [{ channel: "wholesale", from: "active", to: "paused", at: "2026-11-20T09:00:00Z", by: "owner" }],
  },
  storeChannels: { retail: { enabled: true, live: true }, wholesale: { enabled: true, access: "approval", published: true, publishedAt: "2026-11-02T09:00:00Z", moq: 10, minOrderValue: null, tiers: 2 } },
  wholesaleBuyers: { total: 3, byStatus: { pending: 1, approved: 2, invited: 0, rejected: 0, revoked: 0 }, recent: [{ _id: "b1", businessName: "Kola Mart", contactName: "Kola", status: "approved", source: "applied", appliedAt: "2026-11-05T09:00:00Z", decidedAt: "2026-11-06T09:00:00Z", lastSignInAt: null }] },
};
const TICKET = {
  _id: "t1",
  ticketNumber: "TKT-00007",
  subject: "Payout missing",
  message: "Where is my money?",
  category: "wallet",
  priority: "high",
  status: "resolved",
  user: { _id: "u1", name: "Bola", email: "b@x.com" },
  assignedTo: null,
  sla: { targetHours: 4, dueAt: new Date(Date.now() + 3600e3).toISOString(), respondedAt: null, state: "closed" },
  createdAt: "2026-11-14T08:00:00Z",
  business: null,
  replies: [],
  links: { customer: "/users/u1" },
  rating: { score: 2, comment: "Took too long", ratedAt: "2026-11-16T08:00:00Z" },
  reopenCount: 1,
  timeline: [
    { at: "2026-11-14T08:00:00Z", type: "submitted", title: "Ticket submitted", detail: "Payout missing" },
    { at: "2026-11-15T08:00:00Z", type: "reopened", title: "You reopened the ticket", detail: "Still missing" },
  ],
};

beforeEach(() => {
  tokenStore.set("business-token");
  serverStatus.set("up");
  fb = installFakeBackend();
  sockets = installFakeSockets();
});
afterEach(() => {
  adminSession.clear();
  adminStep.clear();
  sockets.restore();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("user detail: channels and wholesale buyers", () => {
  it("shows selling channels with changes, store channels and buyers, and links FELI history for support", async () => {
    signedInAs("support");
    fb.handlers["GET /admin/users/u9"] = () => [200, USER];
    renderApp("/admin/users/u9");
    expect(await screen.findByRole("heading", { name: "Selling channels" })).toBeInTheDocument();
    expect(screen.getByText("Retail only")).toBeInTheDocument();
    expect(within(screen.getByRole("list", { name: "Channel changes" })).getByText("Wholesale: On to Paused")).toBeInTheDocument();
    expect(screen.getByText("On and live")).toBeInTheDocument();
    expect(screen.getByText(/^Published/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Wholesale buyers (3)" })).toBeInTheDocument();
    expect(within(screen.getByRole("list", { name: "Wholesale buyers" })).getByText("Kola Mart")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /FELI history for this business/ })).toHaveAttribute("href", "/admin/users/u9/feli");
  });

  it("finance doesn't get the FELI history link", async () => {
    signedInAs("finance");
    fb.handlers["GET /admin/users/u9"] = () => [200, USER];
    renderApp("/admin/users/u9");
    expect(await screen.findByRole("heading", { name: "Selling channels" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /FELI history/ })).toBeNull();
  });
});

describe("FELI history", () => {
  it("lists what FELI did for the business and filters by kind", async () => {
    const user = userEvent.setup();
    signedInAs("support");
    const queries: string[] = [];
    fb.handlers["GET /admin/feli/audit"] = (_b, _h, url) => (
      queries.push(url.search),
      [200, { entries: [{ id: "e1", kind: "action", user: { id: "s1", name: "Tobi", role: "staff" }, question: "Draft an invoice for Kola", tools: [], areas: ["invoices"], blocked: [], action: { name: "draft_invoice", label: "Draft invoice", proposalId: "p1", params: null }, outcome: "done", reason: null, result: null, createdAt: "2026-11-20T09:00:00Z", decidedAt: "2026-11-20T09:01:00Z" }], total: 1, page: 1, totalPages: 1, business: { _id: "u9", name: "Bola Stores", link: "/users/u9" } }]
    );
    renderApp("/admin/users/u9/feli");
    expect(await screen.findByRole("heading", { name: "FELI history: Bola Stores" })).toBeInTheDocument();
    expect(screen.getAllByText("Draft invoice").length).toBeGreaterThan(0);
    expect(queries[0]).toContain("business=u9");
    await user.selectOptions(screen.getByLabelText("Show"), "action");
    await waitFor(() => expect(queries.some((q) => q.includes("kind=action"))).toBe(true));
  });
});

describe("BiSupplyNet", () => {
  it("supplier detail shows listings with price tiers", async () => {
    signedInAs("reviewer");
    fb.handlers["GET /admin/suppliers/w1"] = () => [200, { supplier: { _id: "w1", businessName: "Wale Wholesale", status: "verified", applicationRef: "BSN-APP-0007", submittedAt: null, profileScore: 64, trustScore: 64, location: "", waitingDays: null, reviewedAt: null, reviewedBy: null, owner: null }, owner: null, business: null, documents: { cacNumber: null, verificationDocument: null }, plan: { tier: "premium", source: "plan", canSell: true }, stats: { products: 1, paidOrders: 0, averageRating: 0, totalReviews: 0 }, history: [], canDecide: false, listings: [{ _id: "l1", name: "Rice 50kg", pricePerUnit: 1000, unit: "bag", minimumOrderQuantity: 5, availableQuantity: 40, isAvailable: true, priceTiers: [{ minQty: 10, pricePerUnit: 950 }, { minQty: 50, pricePerUnit: 900 }] }] }];
    renderApp("/admin/suppliers/w1");
    expect(await screen.findByText("Rice 50kg")).toBeInTheDocument();
    expect(screen.getByText(/Price tiers: 10\+ at .*950 · 50\+ at .*900/)).toBeInTheDocument();
  });

  it("supply order shows tier price, base price, saving and receive status", async () => {
    signedInAs("support");
    fb.handlers["GET /admin/bisupplynet/orders/o1"] = () => [200, { order: { _id: "o1", trackingNo: "BSN-1", productName: "Rice 50kg", quantity: 50, pricePerUnit: 900, tierMinQty: 50, basePricePerUnit: 1000, tierSaving: 5000, addedToInventoryAt: "2026-11-25T09:00:00Z", receivedQuantity: 48, status: "delivered", deliveryAddress: "Lagos", statusHistory: [], createdAt: "2026-11-20T09:00:00Z" }, money: { mode: "live", isTest: false, totalAmount: 45000, commissionRate: 0.03, commissionAmount: 1350, supplierPayout: 43650, escrowStatus: "released", refundAmount: 0, refundStatus: "none", supplierReceived: null, releasedAt: null, refundedAt: null }, buyer: null, supplier: null, ledger: [], dispute: null }];
    renderApp("/admin/bisupplynet/orders/o1");
    expect(await screen.findByText(/tier price from 50 units/)).toBeInTheDocument();
    expect(screen.getByText("Base price")).toBeInTheDocument();
    expect(screen.getByText("Buyer saved")).toBeInTheDocument();
    expect(screen.getByText(/48 units/)).toBeInTheDocument();
  });
});

describe("support", () => {
  it("ticket shows the rating, reopen count and timeline; a reply can carry a file uploaded as the admin", async () => {
    const user = userEvent.setup();
    signedInAs("support");
    fb.handlers["GET /admin/support/tickets/t1"] = () => [200, TICKET];
    fb.handlers["GET /admin/support/assignees"] = () => [200, []];
    fb.handlers["POST /admin/upload/attachment"] = () => [201, { url: "https://res.cloudinary.com/bm/image/upload/bimanage/attachments/a.png", name: "receipt.png", type: "image/png", size: 2048 }];
    fb.handlers["PUT /support/admin/tickets/t1/reply"] = () => [200, TICKET];
    renderApp("/admin/support/tickets/t1");
    expect(await screen.findByText(/2 \/ 5/)).toBeInTheDocument();
    expect(screen.getByText("Took too long")).toBeInTheDocument();
    expect(screen.getByText("1 time")).toBeInTheDocument();
    expect(within(screen.getByRole("list", { name: "Ticket timeline" })).getByText("Customer reopened the ticket")).toBeInTheDocument();
    await user.upload(screen.getByLabelText("Add attach files"), new File(["x"], "receipt.png", { type: "image/png" }));
    expect(await screen.findByText("receipt.png")).toBeInTheDocument();
    expect(last("POST /admin/upload/attachment")?.headers["X-Admin-Request"]).toBe("1");
    expect(last("POST /admin/upload/attachment")?.credentials).toBe("include");
    await user.type(screen.getByLabelText(/Your reply/), "Here is the receipt.");
    await user.click(screen.getByRole("button", { name: "Send reply" }));
    await waitFor(() => expect(last("PUT /support/admin/tickets/t1/reply")?.body).toEqual({ message: "Here is the receipt.", attachments: [{ url: "https://res.cloudinary.com/bm/image/upload/bimanage/attachments/a.png", name: "receipt.png", type: "image/png", size: 2048 }] }));
  });

  it("ratings tab shows the average, spread and low ratings", async () => {
    signedInAs("support");
    fb.handlers["GET /admin/support/tickets"] = () => [200, { tickets: [], total: 0, page: 1, totalPages: 1 }];
    fb.handlers["GET /support/admin/service-requests"] = () => [200, { requests: [], total: 0, page: 1, totalPages: 1 }];
    fb.handlers["GET /admin/support/ratings"] = () => [200, { days: 30, count: 4, average: 3.5, spread: { 1: 0, 2: 1, 3: 0, 4: 2, 5: 1 }, recent: [{ _id: "t1", ticketNumber: "TKT-00007", subject: "Payout missing", score: 2, comment: "Took too long", ratedAt: "2026-11-16T08:00:00Z", reopenCount: 1, assignedTo: null }, { _id: "t2", ticketNumber: "TKT-00008", subject: "Thanks", score: 5, comment: "", ratedAt: "2026-11-17T08:00:00Z", reopenCount: 0, assignedTo: null }] }];
    renderApp("/admin/support/tickets?tab=ratings");
    expect(await screen.findByText("3.5 / 5")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "TKT-00007" })).toHaveAttribute("href", "/admin/support/tickets/t1");
    expect(screen.queryByRole("link", { name: "TKT-00008" })).toBeNull();
  });

  it("the overview lists overdue service requests, tickets waiting on us and low ratings", async () => {
    signedInAs("support");
    renderApp("/admin");
    expect((await screen.findAllByText(/Service requests with no reply in 48h/)).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Tickets waiting on us/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Low ratings this week/).length).toBeGreaterThan(0);
  });
});
