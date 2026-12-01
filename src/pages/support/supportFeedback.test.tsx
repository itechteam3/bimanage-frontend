import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { tokenStore } from "@/lib/auth/tokenStore";
import { serverStatus } from "@/lib/api/serverStatus";
import { installFakeBackend, renderApp, type FakeBackend } from "@/test/fakeBackend";

// Phase 3: ticket resolution & feedback (backend #128), quiet hours (#130)
// and attachment history (#131).

const FILE = (name: string, kind: string, mine = true, sharedAt = "2026-10-24T09:14:00Z") => ({ url: `https://files.example/${name}`, name, type: "", size: 2048, kind, sharedAt, sharedBy: { name: mine ? "Ada" : "BiManage support", mine } });
const FILES = { files: [FILE("receipt.pdf", "pdf", false, "2026-10-24T10:10:00Z"), FILE("shot1.png", "image")], total: 2, page: 1, totalPages: 1, counts: { all: 2, image: 1, pdf: 1, document: 0, spreadsheet: 0, other: 0 } };
const TIMELINE = [
  { at: "2026-10-24T09:14:00Z", type: "submitted", title: "Ticket submitted", detail: "Payment enquiry" },
  { at: "2026-10-24T10:10:00Z", type: "support_reply", title: "Support replied", detail: "1 attachment" },
  { at: "2026-10-25T08:00:00Z", type: "resolved", title: "Marked resolved by support", detail: "" },
];
const RESOLVED = {
  _id: "t1",
  ticketNumber: "TKT-00042",
  subject: "Payment enquiry",
  message: "Where is my transfer?",
  category: "wallet",
  priority: "medium",
  status: "resolved",
  statusLabel: "Resolved, awaiting your confirmation",
  replies: [{ _id: "r1", by: "admin", message: "Sent again, please check.", attachments: [], createdAt: "2026-10-24T10:10:00Z" }],
  timeline: TIMELINE,
  actions: { canConfirm: true, canReopen: true, canRate: true, reopenUntil: null },
  rating: null,
  createdAt: "2026-10-24T09:14:00Z",
  updatedAt: "2026-10-25T08:00:00Z",
};

let fb: FakeBackend;
beforeEach(() => {
  localStorage.clear();
  tokenStore.set("tok");
  serverStatus.set("up");
  fb = installFakeBackend();
  fb.handlers["GET /subscriptions/current"] = () => [200, { plan: "standard", status: "active", features: { messages: true } }];
});
afterEach(() => {
  vi.restoreAllMocks();
  tokenStore.clear();
});
const last = (key: string) => [...fb.calls].reverse().find((c) => c.key === key);

describe("ticket resolution & feedback", () => {
  it("shows the timeline, confirms the fix with a rating, then shows the rating", async () => {
    const user = userEvent.setup();
    let ticket: Record<string, unknown> = { ...RESOLVED };
    fb.handlers["GET /support/tickets/t1"] = () => [200, ticket];
    fb.handlers["GET /support/tickets/t1/attachments"] = () => [200, FILES];
    fb.handlers["POST /support/tickets/t1/confirm"] = (body) => {
      ticket = { ...ticket, status: "closed", statusLabel: "Closed", rating: { score: (body as { score: number }).score, comment: "Quick help" }, actions: { canConfirm: false, canReopen: true, canRate: false, reopenUntil: "2026-11-08T08:00:00Z" } };
      return [200, { message: "Thanks for confirming. The ticket is closed.", ticket }];
    };
    renderApp("/support/tickets/t1");

    const timeline = await screen.findByRole("list", { name: "Ticket timeline" });
    expect(within(timeline).getByText("Marked resolved by support")).toBeInTheDocument();
    expect(screen.getByText("Was the issue fixed?")).toBeInTheDocument();

    await user.click(screen.getByRole("radio", { name: "4 stars" }));
    expect(screen.getByText("4 out of 5: Very good")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Anything to add? (optional)"), "Quick help");
    await user.click(screen.getByRole("button", { name: "Confirm resolution" }));
    await waitFor(() => expect(last("POST /support/tickets/t1/confirm")?.body).toEqual({ score: 4, comment: "Quick help" }));
    expect(await screen.findByText("Thanks for confirming. The ticket is closed.")).toBeInTheDocument();
    expect(screen.getByText(/You rated this 4 out of 5/)).toBeInTheDocument();
    expect(screen.getByText(/You can reopen this ticket until/)).toBeInTheDocument();
  });

  it("reopens with a reason; a short reason gets a friendly message first", async () => {
    const user = userEvent.setup();
    fb.handlers["GET /support/tickets/t1"] = () => [200, RESOLVED];
    fb.handlers["GET /support/tickets/t1/attachments"] = () => [200, FILES];
    fb.handlers["POST /support/tickets/t1/reopen"] = () => [200, { message: "Ticket reopened. Support will reply here.", ticket: { ...RESOLVED, status: "open", statusLabel: "Awaiting support", actions: { canConfirm: false, canReopen: false, canRate: false } } }];
    renderApp("/support/tickets/t1");

    await user.click(await screen.findByRole("button", { name: "No, reopen ticket" }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("What's still not working?"), "no");
    await user.click(within(dialog).getByRole("button", { name: "Reopen ticket" }));
    expect(within(dialog).getByText(/at least 5 characters/)).toBeInTheDocument();
    expect(last("POST /support/tickets/t1/reopen")).toBeUndefined();

    await user.type(within(dialog).getByLabelText("What's still not working?"), "t in my bank yet");
    await user.click(within(dialog).getByRole("button", { name: "Reopen ticket" }));
    await waitFor(() => expect(last("POST /support/tickets/t1/reopen")?.body).toEqual({ reason: "not in my bank yet" }));
  });

  it("shows the server's reason when a ticket can't be reopened", async () => {
    const user = userEvent.setup();
    fb.handlers["GET /support/tickets/t1"] = () => [200, { ...RESOLVED, status: "closed", actions: { canConfirm: false, canReopen: true, canRate: false } , rating: { score: 5 } }];
    fb.handlers["POST /support/tickets/t1/reopen"] = () => [409, { message: "Tickets can be reopened for 14 days after they close. Please open a new ticket and mention TKT-00042.", code: "cannot_reopen" }];
    renderApp("/support/tickets/t1");
    await user.click(await screen.findByRole("button", { name: "Reopen ticket" }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("What's still not working?"), "Still broken here.");
    await user.click(within(dialog).getByRole("button", { name: "Reopen ticket" }));
    expect(await within(dialog).findByText(/reopened for 14 days/)).toBeInTheDocument();
  });

  it("attachment history filters by kind and searches by name", async () => {
    const user = userEvent.setup();
    fb.handlers["GET /support/tickets/t1"] = () => [200, RESOLVED];
    const asked: string[] = [];
    fb.handlers["GET /support/tickets/t1/attachments"] = (_b, _h, url) => {
      const u = url as URL;
      asked.push(u.search);
      if (u.searchParams.get("kind") === "pdf") return [200, { ...FILES, files: [FILES.files[0]], total: 1 }];
      return [200, FILES];
    };
    renderApp("/support/tickets/t1");
    const files = await screen.findByRole("list", { name: "Shared files" });
    expect(within(files).getByText("receipt.pdf")).toBeInTheDocument();
    expect(within(files).getByText(/BiManage support/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "PDFs (1)" }));
    await waitFor(() => expect(within(screen.getByRole("list", { name: "Shared files" })).queryByText("shot1.png")).toBeNull());
    await user.type(screen.getByLabelText("Search files by name"), "receipt{Enter}");
    await waitFor(() => expect(asked.some((q) => q.includes("q=receipt") && q.includes("kind=pdf"))).toBe(true));
  });
});

describe("quiet hours", () => {
  const PREFS = Object.fromEntries(["orders", "inventory", "messages", "tasks", "subscriptions", "withdrawals", "announcements"].map((c) => [c, { inApp: true, email: true }]));
  const body = (quietHours: object, extra = {}) => ({ preferences: PREFS, mandatory: ["security", "payment"], categories: Object.keys(PREFS), quietHours, quietNow: false, quietUntil: null, ...extra });

  it("turns quiet hours on with times and saves them", async () => {
    const user = userEvent.setup();
    let quiet = { enabled: false, start: "22:00", end: "07:00", timezone: "Africa/Lagos" };
    fb.handlers["GET /notifications/preferences"] = () => [200, body(quiet)];
    fb.handlers["PUT /notifications/preferences"] = (b) => {
      quiet = { ...quiet, ...(b as { quietHours: typeof quiet }).quietHours };
      return [200, body(quiet)];
    };
    renderApp("/notifications/preferences");
    await user.click(await screen.findByRole("switch"));
    const from = screen.getByLabelText("From");
    await user.clear(from);
    await user.type(from, "21:30");
    expect(screen.getByText(/Daily pause: 9:30 PM to 7:00 AM/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Save quiet hours" }));
    await waitFor(() => expect(last("PUT /notifications/preferences")?.body).toEqual({ quietHours: { enabled: true, start: "21:30", end: "07:00", timezone: "Africa/Lagos" } }));
    expect(await screen.findByText("Quiet hours saved.")).toBeInTheDocument();
  });

  it("shows when the pause is on now, and puts server field errors on the right field", async () => {
    const user = userEvent.setup();
    fb.handlers["GET /notifications/preferences"] = () => [200, body({ enabled: true, start: "22:00", end: "07:00", timezone: "Africa/Lagos" }, { quietNow: true, quietUntil: "2026-12-02T06:00:00Z" })];
    fb.handlers["PUT /notifications/preferences"] = () => [400, { message: "Choose a time zone from the list.", field: "quietHours.timezone", errors: [{ field: "quietHours.timezone", message: "Choose a time zone from the list." }] }];
    renderApp("/notifications/preferences");
    expect(await screen.findByText(/Quiet hours are on now, until/)).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText("Time zone"), "Europe/London");
    await user.click(screen.getByRole("button", { name: "Save quiet hours" }));
    expect(await screen.findByText("Choose a time zone from the list.")).toBeInTheDocument();
  });

  it("start and end can't match", async () => {
    const user = userEvent.setup();
    fb.handlers["GET /notifications/preferences"] = () => [200, body({ enabled: true, start: "22:00", end: "07:00", timezone: "Africa/Lagos" })];
    renderApp("/notifications/preferences");
    const until = await screen.findByLabelText("Until");
    await user.clear(until);
    await user.type(until, "22:00");
    await user.click(screen.getByRole("button", { name: "Save quiet hours" }));
    expect(await screen.findByText("Start and end can't be the same time.")).toBeInTheDocument();
    expect(last("PUT /notifications/preferences")).toBeUndefined();
  });
});

describe("conversation attachment history", () => {
  it("opens from the conversation actions", async () => {
    const user = userEvent.setup();
    fb.handlers["GET /messages/conversations"] = () => [200, { conversations: [], total: 0, page: 1, totalPages: 1 }];
    fb.handlers["GET /messages/conversations/c1"] = () => [200, { conversation: { _id: "c1", type: "supplier", title: "Lagos Trade Hub", related: null, muted: false, blocked: null }, messages: [], page: 1, hasMore: false }];
    fb.handlers["GET /messages/conversations/c1/attachments"] = () => [200, { ...FILES, retention: "Messages and their files are kept for 6 months, then removed." }];
    renderApp("/messages/c1");
    await user.click(await screen.findByRole("button", { name: "Attachment history" }));
    const dialog = await screen.findByRole("dialog", { name: "Attachment history" });
    expect(await within(dialog).findByText("receipt.pdf")).toBeInTheDocument();
    expect(within(dialog).getByText(/kept for 6 months/)).toBeInTheDocument();
  });
});
