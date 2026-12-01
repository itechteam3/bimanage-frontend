import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { tokenStore } from "@/lib/auth/tokenStore";
import { serverStatus } from "@/lib/api/serverStatus";
import { installFakeBackend, renderApp, type FakeBackend } from "@/test/fakeBackend";
import { installFakeSockets } from "@/test/fakeSocket";
import { adminSession, adminStep } from "./lib/session";
import type { AdminMe, Capability } from "./lib/types";

// Launch services queue in /admin (Start a Business, backend #129).

let fb: FakeBackend;
let sockets: ReturnType<typeof installFakeSockets>;
const last = (key: string) => [...fb.calls].reverse().find((c) => c.key === key);
const ADMIN_ID = "64b000000000000000000001";
const CAN: Record<string, Capability[]> = {
  admin: ["stats.read", "users.read", "support.manage", "money.manage", "services.settings"],
  support: ["stats.read", "users.read", "support.manage"],
};
const me = (role: "admin" | "support"): AdminMe => ({ _id: ADMIN_ID, name: `Ada ${role}`, email: `${role}@bitechteam.test`, role, roleLabel: role, isActive: true, twoFactorEnabled: true, lastLogin: null, can: CAN[role]! });
function signedInAs(role: "admin" | "support") {
  adminSession.set(`admin-token-${role}`);
  fb.handlers["GET /admin/me"] = () => [200, me(role)];
}

const FR = (state: string, overdue = false) => ({ targetHours: 48, dueAt: new Date(Date.now() + (overdue ? -3600e3 : 20 * 3600e3)).toISOString(), respondedAt: null, state, overdue });
const ROW = { _id: "sr1", requestNumber: "SVC-2026-0007", serviceType: "domain", serviceLabel: "Custom domain help", status: "submitted", statusLabel: "Request submitted", businessName: "Dior Factory LTD.", contactEmail: "sam@x.com", domainName: "diorfactory.com.ng", assignedTo: null, overdue: true, firstResponse: FR("overdue", true), quoteTotal: null, quoteStatus: null, refundOwed: false, createdAt: "2026-11-28T09:00:00Z", updatedAt: "2026-11-28T09:00:00Z" };
const COUNTS = { submitted: 1, awaiting_team: 2, awaiting_customer: 0, quote_sent: 1, processing: 0, completed: 3, unable_to_proceed: 0, open: 4, all: 7, overdue: 1 };
const DETAIL = {
  _id: "sr1",
  requestNumber: "SVC-2026-0007",
  serviceType: "domain",
  serviceLabel: "Custom domain help",
  status: "awaiting_team",
  statusLabel: "Awaiting BiManage team response",
  businessName: "Dior Factory LTD.",
  contactEmail: "sam@x.com",
  contactPhone: "",
  description: "Register diorfactory.com.ng for my store.",
  attachments: [],
  cac: null,
  domain: { name: "diorfactory.com.ng", alreadyOwned: false, owner: { name: "Dior Factory LTD.", email: "sam@x.com" }, registrar: "", dns: { nameservers: [], records: [], notes: "" }, registeredAt: null, renewalDate: null, ownershipNote: "The domain is registered in your name or your business's name. You always keep ownership.", reminded30At: null, reminded7At: null },
  setup: null,
  business: "u1",
  user: { _id: "u1", name: "Samuel Adebayo", email: "sam@x.com" },
  assignedTo: null,
  assignedAt: null,
  firstResponse: FR("on_track"),
  infoRequest: null,
  quote: null,
  refunds: [],
  unableReason: "",
  timeline: [
    { _id: "e1", type: "submitted", visibility: "customer", internal: false, by: "customer", actorName: "Samuel Adebayo", from: null, status: "submitted", statusLabel: "Request submitted", message: "Register diorfactory.com.ng for my store.", attachments: [], documents: [], amount: null, reference: null, at: "2026-11-28T09:00:00Z" },
    { _id: "e2", type: "note", visibility: "internal", internal: true, by: "team", actorName: "Ada support", from: null, status: null, statusLabel: null, message: "Check .com.ng availability first.", attachments: [], documents: [], amount: null, reference: null, at: "2026-11-28T10:00:00Z" },
  ],
  completedAt: null,
  createdAt: "2026-11-28T09:00:00Z",
  updatedAt: "2026-11-28T10:00:00Z",
};

beforeEach(() => {
  tokenStore.set("business-token");
  serverStatus.set("up");
  fb = installFakeBackend();
  sockets = installFakeSockets();
  fb.handlers["GET /admin/services/requests"] = () => [200, { requests: [ROW], total: 1, page: 1, totalPages: 1, counts: COUNTS }];
  fb.handlers["GET /admin/services/settings"] = () => [200, { cacEnabled: false }];
  fb.handlers["GET /admin/services/requests/sr1"] = () => [200, DETAIL];
  fb.handlers["GET /admin/support/assignees"] = () => [200, [{ _id: ADMIN_ID, name: "Ada support", email: "support@bitechteam.test", role: "support" }]];
});
afterEach(() => {
  adminSession.clear();
  adminStep.clear();
  sockets.restore();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("launch services queue", () => {
  it("shows status tabs with counts, the 48-hour flag and filters", async () => {
    const user = userEvent.setup();
    signedInAs("support");
    renderApp("/admin/services/requests");
    expect(await screen.findByRole("heading", { name: "Launch services" })).toBeInTheDocument();
    const nav = screen.getAllByRole("navigation", { name: "Admin" })[0]!;
    expect(within(nav).getByRole("link", { name: "Launch services" })).toHaveAttribute("href", "/admin/services/requests");
    expect(await screen.findByRole("tab", { name: /Open\s*4/ })).toHaveAttribute("aria-selected", "true");
    expect((await screen.findAllByText(/Overdue \(48h\)/)).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("link", { name: "SVC-2026-0007" })[0]).toHaveAttribute("href", "/admin/services/requests/sr1");
    const queries: string[] = [];
    fb.handlers["GET /admin/services/requests"] = (_b, _h, url) => (queries.push(url.search), [200, { requests: [ROW], total: 1, page: 1, totalPages: 1, counts: COUNTS }]);
    await user.click(screen.getByRole("tab", { name: /Overdue/ }));
    await waitFor(() => expect(queries.some((q) => q.includes("overdue=true"))).toBe(true));
    // The CAC setting: a support agent can see it but not change it.
    expect(await screen.findByText(/Only an admin can open or close CAC registration requests/)).toBeInTheDocument();
  });

  it("an admin opens CAC registration requests", async () => {
    const user = userEvent.setup();
    signedInAs("admin");
    fb.handlers["PUT /admin/services/settings"] = () => [200, { cacEnabled: true }];
    renderApp("/admin/services/requests");
    await user.click(await screen.findByRole("button", { name: "Open CAC requests" }));
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Open requests" }));
    await waitFor(() => expect(last("PUT /admin/services/settings")?.body).toEqual({ cacEnabled: true }));
  });
});

describe("launch service request detail", () => {
  it("shows internal notes, takes the request and sends a quote with line items", async () => {
    const user = userEvent.setup();
    signedInAs("support");
    fb.handlers["PUT /admin/services/requests/sr1/assign"] = () => [200, DETAIL];
    fb.handlers["POST /admin/services/requests/sr1/quote"] = () => [201, DETAIL];
    renderApp("/admin/services/requests/sr1");
    expect(await screen.findByText("Check .com.ng availability first.")).toBeInTheDocument();
    expect(screen.getByText("Internal")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Take this request" }));
    await waitFor(() => expect(last("PUT /admin/services/requests/sr1/assign")?.body).toEqual({ adminId: ADMIN_ID }));
    await user.click(screen.getByRole("button", { name: "Send quote" }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("Line 1: description"), "Domain registration (1 year)");
    await user.type(within(dialog).getByLabelText("Line 1: amount (NGN)"), "15,000");
    await user.click(within(dialog).getByRole("button", { name: "Add line" }));
    await user.type(within(dialog).getByLabelText("Line 2: description"), "Connection to your store");
    await user.type(within(dialog).getByLabelText("Line 2: amount (NGN)"), "10000");
    await user.click(within(dialog).getByRole("button", { name: /Send quote \(₦25,000/ }));
    await waitFor(() =>
      expect(last("POST /admin/services/requests/sr1/quote")?.body).toEqual({
        items: [
          { description: "Domain registration (1 year)", amount: 15000 },
          { description: "Connection to your store", amount: 10000 },
        ],
      })
    );
    expect(await screen.findByText(/Quote sent/)).toBeInTheDocument();
  });

  it("saves the domain record and closes a request with a reason", async () => {
    const user = userEvent.setup();
    signedInAs("support");
    fb.handlers["PUT /admin/services/requests/sr1/domain"] = () => [200, DETAIL];
    fb.handlers["POST /admin/services/requests/sr1/unable"] = () => [200, DETAIL];
    renderApp("/admin/services/requests/sr1");
    await user.click(await screen.findByRole("button", { name: "Edit domain details" }));
    await user.type(screen.getByLabelText("Registrar"), "Whogohost");
    await user.type(screen.getByLabelText(/DNS records/), "CNAME shop cname.example.com 3600");
    await user.type(screen.getByLabelText(/Renewal date/), "2027-12-01");
    await user.click(screen.getByRole("button", { name: "Save domain details" }));
    await waitFor(() =>
      expect(last("PUT /admin/services/requests/sr1/domain")?.body).toEqual({
        registrar: "Whogohost",
        dns: { nameservers: [], records: [{ type: "CNAME", host: "shop", value: "cname.example.com", ttl: 3600 }], notes: "" },
        registeredAt: null,
        renewalDate: "2027-12-01",
      })
    );
    await user.click(screen.getByRole("button", { name: "Unable to proceed" }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("Reason for the customer"), "The domain is already taken.");
    await user.click(within(dialog).getByRole("button", { name: "Close request" }));
    await waitFor(() => expect(last("POST /admin/services/requests/sr1/unable")?.body).toEqual({ reason: "The domain is already taken." }));
  });

  it("shows a 409 in words and lets finance settle a refund", async () => {
    const user = userEvent.setup();
    signedInAs("admin");
    const refund = { _id: "rf1", reference: "BMSVC-9", amount: 25000, reason: "unable_to_proceed", status: "owed", recordedAt: "2026-11-29T09:00:00Z", settledAt: null, note: "" };
    fb.handlers["GET /admin/services/requests/sr1"] = () => [200, { ...DETAIL, status: "processing", statusLabel: "In progress", refunds: [refund] }];
    fb.handlers["POST /admin/services/requests/sr1/refunds/rf1/settle"] = () => [200, DETAIL];
    fb.handlers["POST /admin/services/requests/sr1/complete"] = () => [409, { message: 'This request is "Completed", so you can\'t mark it completed right now.', code: "INVALID_STATUS" }];
    renderApp("/admin/services/requests/sr1");
    await user.click(await screen.findByRole("button", { name: "Mark refund settled" }));
    await waitFor(() => expect(last("POST /admin/services/requests/sr1/refunds/rf1/settle")).toBeTruthy());
    await user.click(screen.getByRole("button", { name: "Mark completed" }));
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Mark completed" }));
    expect(await screen.findByText(/so you can't mark it completed right now/)).toBeInTheDocument();
  });
});
