import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { tokenStore } from "@/lib/auth/tokenStore";
import { serverStatus } from "@/lib/api/serverStatus";
import { installFakeBackend, renderApp, type FakeBackend } from "@/test/fakeBackend";
import { paystackRedirect } from "@/lib/services/api";
import { tourFor } from "@/lib/tours/tours";

// Start a Business (The BiManage team launch services, backend #129): the Launch Hub,
// request forms, the submitted page, tracking with quote payment and replies.

const STATUSES = [
  ["submitted", "Request submitted"],
  ["awaiting_team", "Awaiting BiManage team response"],
  ["awaiting_customer", "Awaiting your information"],
  ["quote_sent", "Quote sent / Awaiting payment"],
  ["processing", "In progress"],
  ["completed", "Completed"],
  ["unable_to_proceed", "Unable to proceed"],
].map(([value, label]) => ({ value, label }));
const catalog = (cacOpen: boolean, paymentsAvailable = true) => ({
  services: [
    { type: "cac", label: "CAC business registration", available: cacOpen, note: "CAC registration is filed with the Corporate Affairs Commission by an authorised agent working with the BiManage team.", unavailableMessage: cacOpen ? null : "CAC business registration isn't open yet. We'll let you know as soon as it is." },
    { type: "domain", label: "Custom domain help", available: true, note: "The domain is registered in your name or your business's name. You always keep ownership.", unavailableMessage: null },
    { type: "business_setup", label: "Business set-up help", available: true, note: "", unavailableMessage: null },
  ],
  statuses: STATUSES,
  firstResponseHours: 48,
  paymentsAvailable,
});
const label = (s: string) => STATUSES.find((x) => x.value === s)!.label;
const view = (over: Record<string, unknown> = {}) => {
  const status = (over.status as string) ?? "submitted";
  return {
    _id: "r1",
    requestNumber: "SVC-2026-0001",
    serviceType: "cac",
    serviceLabel: "CAC business registration",
    status,
    statusLabel: label(status),
    businessName: "Dior Factory LTD.",
    contactEmail: "sam@x.com",
    contactPhone: "",
    description: "Register Dior Factory as a limited company.",
    attachments: [],
    cac: { entityType: "limited_company", proposedNames: ["Dior Factory Ltd"], natureOfBusiness: "", note: "CAC registration is filed with the Corporate Affairs Commission by an authorised agent working with the BiManage team." },
    domain: null,
    setup: null,
    infoRequest: null,
    quote: null,
    refundInProgress: false,
    unableReason: "",
    actions: { reply: true, pay: false, declineQuote: false },
    timeline: [{ _id: "e1", type: "submitted", by: "you", status: "submitted", statusLabel: "Request submitted", message: "Register Dior Factory as a limited company.", attachments: [], documents: [], amount: null, at: "2026-12-01T09:00:00Z" }],
    completedAt: null,
    createdAt: "2026-12-01T09:00:00Z",
    updatedAt: "2026-12-01T09:00:00Z",
    ...over,
  };
};
const QUOTE = { version: 1, items: [{ description: "CAC filing (authorised agent)", amount: 45000 }, { description: "Name search", amount: 5000 }], total: 50000, currency: "NGN", note: "Includes two name searches.", status: "sent", sentAt: "2026-12-01T10:00:00Z", declinedAt: null, declinedReason: "", paidAt: null };

let fb: FakeBackend;
let cacOpen: boolean;
beforeEach(() => {
  localStorage.clear();
  tokenStore.set("tok");
  serverStatus.set("up");
  fb = installFakeBackend();
  cacOpen = true;
  fb.handlers["GET /subscriptions/current"] = () => [200, { plan: "standard", status: "active", features: {} }];
  fb.handlers["GET /services/catalog"] = () => [200, catalog(cacOpen)];
  fb.handlers["GET /services/requests"] = () => [200, { requests: [], total: 0, page: 1, totalPages: 1 }];
});
afterEach(() => {
  vi.restoreAllMocks();
  tokenStore.clear();
});
const last = (key: string) => [...fb.calls].reverse().find((c) => c.key === key);

describe("Launch Hub", () => {
  it("lists the services, links sourcing to the interest page, and is in the main navigation", async () => {
    renderApp("/start-a-business");
    expect(await screen.findByRole("heading", { name: "Business Launch Hub" })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Start a Business" }).some((a) => a.getAttribute("href") === "/start-a-business")).toBe(true);
    expect(screen.getByRole("link", { name: /Request assistance/ })).toHaveAttribute("href", "/start-a-business/setup");
    const sourcing = screen.getByRole("heading", { name: "International product sourcing" }).closest("li")!;
    expect(within(sourcing).getByRole("link", { name: /Register your interest/ })).toHaveAttribute("href", "/source/international");
    expect(await screen.findByText("No active requests yet")).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/Buy 13|—/);
  });

  it("shows CAC as opening soon when it isn't open", async () => {
    cacOpen = false;
    renderApp("/start-a-business");
    const card = (await screen.findByRole("heading", { name: "CAC registration assistance" })).closest("li")!;
    expect(await within(card).findByText(/isn't open yet/)).toBeInTheDocument();
    expect(within(card).getByText("Opening soon")).toBeInTheDocument();
  });

  it("has guided tours for the hub and for request tracking", () => {
    expect(tourFor("/start-a-business")?.id).toBe("launch-hub");
    expect(tourFor("/services/requests/r1")?.id).toBe("service-request");
    expect(tourFor("/services/requests/r1/submitted")).toBeUndefined();
  });
});

describe("CAC registration request", () => {
  it("sends the registration details and opens the submitted page", async () => {
    const user = userEvent.setup();
    fb.handlers["POST /services/requests"] = () => [201, { message: "Request submitted", request: view() }];
    fb.handlers["GET /services/requests/r1"] = () => [200, view()];
    renderApp("/start-a-business/cac/request?type=limited_company");
    expect(await screen.findByText(/authorised agent/)).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Private company" })).toBeChecked();
    await user.type(screen.getByLabelText(/Proposed business name/), "Dior Factory Ltd");
    await user.click(screen.getByRole("button", { name: "Add another name" }));
    await user.type(screen.getByLabelText("Alternative name 1"), "Dior Clothing Ltd");
    await user.type(screen.getByLabelText(/Describe the business activity/), "Clothing factory owned by Samuel Adebayo.");
    await user.type(screen.getByLabelText("Phone number"), "+234 803 555 0190");
    await user.click(screen.getByRole("button", { name: "Submit CAC request" }));
    await waitFor(() =>
      expect(last("POST /services/requests")?.body).toEqual({
        serviceType: "cac",
        description: "Clothing factory owned by Samuel Adebayo.",
        cac: { entityType: "limited_company", proposedNames: ["Dior Factory Ltd", "Dior Clothing Ltd"] },
        contactPhone: "+234 803 555 0190",
      })
    );
    expect(await screen.findByRole("heading", { name: "Your request is in good hands." })).toBeInTheDocument();
    expect(screen.getByText("SVC-2026-0001")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Track this request" })).toHaveAttribute("href", "/services/requests/r1");
  });

  it("checks the form before sending", async () => {
    const user = userEvent.setup();
    renderApp("/start-a-business/cac/request");
    await user.click(await screen.findByRole("button", { name: "Submit CAC request" }));
    expect(await screen.findByText("Choose the type of registration.")).toBeInTheDocument();
    expect(screen.getByText("Give at least one proposed business name.")).toBeInTheDocument();
    expect(fb.calls.some((c) => c.key === "POST /services/requests")).toBe(false);
  });

  it("shows the closed state instead of the form when CAC isn't open", async () => {
    cacOpen = false;
    renderApp("/start-a-business/cac/request");
    expect(await screen.findByRole("heading", { name: "CAC registration isn't open yet" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Submit CAC request" })).toBeNull();
  });

  it("switches to the closed state when CAC closes while the form is open", async () => {
    const user = userEvent.setup();
    fb.handlers["POST /services/requests"] = () => {
      cacOpen = false;
      return [403, { message: "CAC business registration isn't open yet. We'll let you know as soon as it is.", code: "CAC_UNAVAILABLE", field: "serviceType" }];
    };
    renderApp("/start-a-business/cac/request?type=business_name");
    await user.type(await screen.findByLabelText(/Proposed business name/), "Dior Stitches");
    await user.type(screen.getByLabelText(/Describe the business activity/), "Tailoring and alterations in Yaba.");
    await user.click(screen.getByRole("button", { name: "Submit CAC request" }));
    expect(await screen.findByRole("heading", { name: "CAC registration isn't open yet" })).toBeInTheDocument();
  });
});

describe("custom domain request", () => {
  it("puts a server error on the domain field and sends the owner separately", async () => {
    const user = userEvent.setup();
    fb.handlers["POST /services/requests"] = () => [400, { message: "The domain must be registered in your name or your business's name, so you always keep ownership.", field: "domain.owner", errors: [{ field: "domain.owner", message: "The domain must be registered in your name or your business's name, so you always keep ownership." }] }];
    renderApp("/start-a-business/domain/request?kind=connect");
    await user.type(await screen.findByLabelText(/Domain name/), "diorfactory");
    await user.selectOptions(screen.getByLabelText("Preferred domain extension"), ".com.ng");
    await user.type(screen.getByLabelText(/Where is the domain registered now/), "Whogohost");
    await user.type(screen.getByLabelText("Owner name (optional)"), "The BiManage team");
    await user.type(screen.getByLabelText(/how you plan to use this domain/), "Point it at my BiManage store.");
    await user.click(screen.getByRole("button", { name: "Submit domain request" }));
    await waitFor(() =>
      expect(last("POST /services/requests")?.body).toEqual({
        serviceType: "domain",
        description: "Assistance: Connect an existing domain\n\nPoint it at my BiManage store.",
        domain: { name: "diorfactory.com.ng", alreadyOwned: true, owner: { name: "The BiManage team", email: "" }, registrar: "Whogohost" },
      })
    );
    const owner = screen.getByLabelText("Owner name (optional)");
    expect(await screen.findByText(/you always keep ownership\./)).toBeInTheDocument();
    expect(owner).toHaveAttribute("aria-invalid", "true");
  });
});

describe("business setup request", () => {
  it("is read-only for team members: only the owner can send", async () => {
    fb.handlers["GET /settings/my-role"] = () => [200, { role: "manager", permissions: {}, businessId: "u9" }];
    renderApp("/start-a-business/setup");
    expect(await screen.findByText(/Only the business owner can send a service request/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Submit assistance request" })).toBeDisabled();
  });

  it("sends the stage and needs with the description", async () => {
    const user = userEvent.setup();
    fb.handlers["POST /services/requests"] = () => [201, { message: "Request submitted", request: view({ serviceType: "business_setup", cac: null, setup: { needs: ["Branding"] } }) }];
    fb.handlers["GET /services/requests/r1"] = () => [200, view({ serviceType: "business_setup", cac: null, setup: { needs: ["Branding"] } })];
    renderApp("/start-a-business/setup");
    await user.selectOptions(await screen.findByLabelText("Where are you in your business journey?"), "idea");
    await user.click(screen.getByRole("checkbox", { name: "Branding" }));
    await user.type(screen.getByLabelText(/Tell us a little more/), "I want to launch a skincare line.");
    await user.click(screen.getByRole("button", { name: "Submit assistance request" }));
    await waitFor(() => expect(last("POST /services/requests")?.body).toEqual({ serviceType: "business_setup", description: "Stage: Idea stage\n\nI want to launch a skincare line.", setup: { needs: ["Branding"] } }));
    expect(await screen.findByRole("heading", { level: 1, name: "Request submitted" })).toBeInTheDocument();
  });
});

describe("request tracking", () => {
  it("pays a quote through Paystack", async () => {
    const user = userEvent.setup();
    const go = vi.spyOn(paystackRedirect, "go").mockImplementation(() => {});
    fb.handlers["GET /services/requests/r1"] = () => [200, view({ status: "quote_sent", quote: QUOTE, actions: { reply: true, pay: true, declineQuote: true } })];
    fb.handlers["POST /services/requests/r1/quote/pay"] = () => [201, { authorizationUrl: "https://checkout.paystack.com/abc", reference: "BMSVC-1", amount: 50000, currency: "NGN" }];
    renderApp("/services/requests/r1");
    const quote = await screen.findByRole("region", { name: "Quote" });
    expect(within(quote).getByText("CAC filing (authorised agent)")).toBeInTheDocument();
    await user.click(within(quote).getByRole("button", { name: /Pay ₦50,000/ }));
    await waitFor(() => expect(go).toHaveBeenCalledWith("https://checkout.paystack.com/abc"));
  });

  it("declines a quote with a reason", async () => {
    const user = userEvent.setup();
    let r = view({ status: "quote_sent", quote: QUOTE, actions: { reply: true, pay: true, declineQuote: true } });
    fb.handlers["GET /services/requests/r1"] = () => [200, r];
    fb.handlers["POST /services/requests/r1/quote/decline"] = () => {
      r = view({ status: "awaiting_team", quote: { ...QUOTE, status: "declined", declinedReason: "Too expensive" } });
      return [200, r];
    };
    renderApp("/services/requests/r1");
    await user.click(await screen.findByRole("button", { name: "Decline quote" }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("Reason (optional)"), "Too expensive");
    await user.click(within(dialog).getByRole("button", { name: "Decline quote" }));
    await waitFor(() => expect(last("POST /services/requests/r1/quote/decline")?.body).toEqual({ reason: "Too expensive" }));
    expect(await screen.findByText("Your reason: Too expensive")).toBeInTheDocument();
  });

  it("confirms the payment on return from Paystack", async () => {
    fb.handlers["GET /services/requests/r1"] = () => [200, view({ status: "quote_sent", quote: QUOTE, actions: { reply: true, pay: true, declineQuote: true } })];
    fb.handlers["POST /services/requests/r1/quote/verify"] = () => [200, { status: "success", request: view({ status: "processing", quote: { ...QUOTE, status: "paid", paidAt: "2026-12-01T11:00:00Z" } }) }];
    const router = renderApp("/services/requests/r1?reference=BMSVC-1");
    await waitFor(() => expect(last("POST /services/requests/r1/quote/verify")?.body).toEqual({ reference: "BMSVC-1" }));
    expect(await screen.findByText(/Payment received. Work on your request has started./)).toBeInTheDocument();
    await waitFor(() => expect(router.state.location.search).toBe(""));
  });

  it("answers an information request with a message and files", async () => {
    const user = userEvent.setup();
    fb.handlers["GET /services/requests/r1"] = () => [200, view({ status: "awaiting_customer", infoRequest: { message: "Please send a valid ID for each director.", documents: ["Director ID"], requestedAt: "2026-12-01T10:00:00Z" } })];
    fb.handlers["POST /services/requests/r1/messages"] = () => [200, view({ status: "awaiting_team" })];
    renderApp("/services/requests/r1");
    expect(await screen.findByText("Please send a valid ID for each director.")).toBeInTheDocument();
    const form = screen.getByRole("form", { name: "Reply to the BiManage team" });
    await user.type(within(form).getByLabelText("Your message"), "ID attached.");
    await user.click(within(form).getByRole("button", { name: "Send message" }));
    await waitFor(() => expect(last("POST /services/requests/r1/messages")?.body).toEqual({ message: "ID attached." }));
    expect(await screen.findByText(/Message sent/)).toBeInTheDocument();
  });

  it("shows the domain owner, registrar and DNS separately, with renewal reminders", async () => {
    fb.handlers["GET /services/requests/r1"] = () => [
      200,
      view({
        serviceType: "domain",
        serviceLabel: "Custom domain help",
        status: "completed",
        cac: null,
        actions: { reply: false, pay: false, declineQuote: false },
        domain: { name: "diorfactory.com.ng", alreadyOwned: false, owner: { name: "Dior Factory LTD.", email: "sam@x.com" }, registrar: "Whogohost", dns: { nameservers: ["ns1.example.com"], records: [{ type: "CNAME", host: "shop", value: "cname.example.com", ttl: 3600 }], notes: "" }, registeredAt: "2026-12-01T00:00:00Z", renewalDate: "2027-12-01T00:00:00Z", ownershipNote: "The domain is registered in your name or your business's name. You always keep ownership." },
      }),
    ];
    renderApp("/services/requests/r1");
    const card = await screen.findByRole("region", { name: "Your domain" });
    expect(within(card).getByRole("heading", { name: "Owner" })).toBeInTheDocument();
    expect(within(card).getByRole("heading", { name: "Registrar" })).toBeInTheDocument();
    expect(within(card).getByRole("heading", { name: "DNS" })).toBeInTheDocument();
    expect(within(card).getByText(/CNAME shop cname.example.com/)).toBeInTheDocument();
    expect(within(card).getByText(/30 days and 7 days before/)).toBeInTheDocument();
    expect(screen.queryByRole("form", { name: "Reply to the BiManage team" })).toBeNull();
  });

  it("lists my requests by open and closed", async () => {
    const user = userEvent.setup();
    fb.handlers["GET /services/requests"] = (_b, _h, url) => [200, { requests: url.searchParams.get("status") === "closed" ? [] : [{ _id: "r1", requestNumber: "SVC-2026-0001", serviceType: "domain", serviceLabel: "Custom domain help", status: "quote_sent", statusLabel: "Quote sent / Awaiting payment", domainName: "diorfactory.com.ng", quoteTotal: 25000, createdAt: "2026-12-01T09:00:00Z", updatedAt: "2026-12-01T09:00:00Z" }], total: 1, page: 1, totalPages: 1 }];
    renderApp("/services/requests");
    const row = await screen.findByRole("link", { name: /Custom domain assistance/ });
    expect(row).toHaveAttribute("href", "/services/requests/r1");
    expect(within(row).getByText(/Quote ₦25,000/)).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Closed" }));
    expect(await screen.findByText("No closed requests")).toBeInTheDocument();
  });
});

describe("who sees service requests (security review L12)", () => {
  it("a teammate doesn't see requests or the My requests link, and isn't fetched", async () => {
    fb.handlers["GET /settings/my-role"] = () => [200, { role: "staff", permissions: {}, businessId: "u0" }];
    renderApp("/start-a-business");
    expect(await screen.findByRole("heading", { name: "Business Launch Hub" })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("link", { name: "My requests" })).not.toBeInTheDocument());
    expect(screen.queryByRole("region", { name: "Your service requests" })).not.toBeInTheDocument();
    expect(fb.calls.some((c) => c.key === "GET /services/requests")).toBe(false);
  });

  it("a teammate opening a request link gets a friendly note", async () => {
    fb.handlers["GET /settings/my-role"] = () => [200, { role: "manager", permissions: {}, businessId: "u0" }];
    renderApp("/services/requests/r1");
    expect(await screen.findByText(/Only the business owner or an admin can see service requests/)).toBeInTheDocument();
    expect(fb.calls.some((c) => c.key === "GET /services/requests/r1")).toBe(false);
  });

  it("a team admin sees them", async () => {
    fb.handlers["GET /settings/my-role"] = () => [200, { role: "admin", permissions: {}, businessId: "u0" }];
    renderApp("/start-a-business");
    expect(await screen.findByRole("link", { name: "My requests" })).toBeInTheDocument();
  });
});
