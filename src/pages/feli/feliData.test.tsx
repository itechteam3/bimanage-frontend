import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { tokenStore } from "@/lib/auth/tokenStore";
import { serverStatus } from "@/lib/api/serverStatus";
import { installFakeBackend, renderApp, type FakeBackend } from "@/test/fakeBackend";
import { sourceLink } from "@/lib/feli/api";
import { sourceRange } from "./FeliPages";

// FELI answers from real business data (backend #132): sources on answers,
// "What FELI can see" and the action history.

const USAGE = { unlimited: true, limit: null, used: 0, remaining: null, resetsAt: null };
const AREAS = [
  { key: "sales", label: "Sales", description: "Sales totals by period and channel.", enabled: true, allowedForYou: true, active: true, reason: null },
  { key: "wallet", label: "Wallet", description: "Wallet balance and payouts.", enabled: true, allowedForYou: true, active: true, reason: null },
  { key: "customers", label: "Customers", description: "Customer counts and top customers by name.", enabled: false, allowedForYou: true, active: false, reason: "switched_off" },
];

let fb: FakeBackend;
beforeEach(() => {
  localStorage.clear();
  tokenStore.set("tok");
  serverStatus.set("up");
  fb = installFakeBackend();
  fb.handlers["GET /subscriptions/current"] = () => [200, { plan: "standard", status: "active", features: {} }];
  fb.handlers["GET /feli/history"] = () => [200, { messages: [], proposal: null, usage: USAGE }];
  fb.handlers["GET /feli/usage"] = () => [200, { usage: USAGE, actions: [], tier: "standard" }];
  fb.handlers["GET /feli/suggestions"] = () => [200, { suggestions: [] }];
});
afterEach(() => {
  vi.restoreAllMocks();
  tokenStore.clear();
});
const last = (key: string) => [...fb.calls].reverse().find((c) => c.key === key);

describe("sources on answers", () => {
  it("shows where the figures came from, the dates, and what FELI couldn't use", async () => {
    const user = userEvent.setup();
    fb.handlers["POST /feli/chat"] = () => [
      200,
      {
        reply: "Based on your sales from 23 to 29 Nov.\n\nYou sold **₦482,500** last week.",
        proposal: null,
        restriction: null,
        handoff: null,
        usage: USAGE,
        basedOn: "Based on your sales from 23 to 29 Nov.",
        sources: [
          { tool: "sales_summary", area: "sales", label: "Sales, retail + wholesale", from: "2026-11-23T00:00:00+01:00", to: "2026-11-29T23:59:59+01:00", generatedAt: "2026-12-01T10:00:00Z", link: "/sales?from=2026-11-23" },
          { tool: "stock_levels", area: "inventory", label: "Stock levels", from: null, to: null, generatedAt: "2026-12-01T10:00:00Z", link: "https://evil.example/x" },
        ],
        dataAreas: { used: ["sales"], blocked: [{ area: "customers", label: "Customers", reason: "switched_off" }] },
        uncertainty: null,
      },
    ];
    renderApp("/feli");
    await user.type(await screen.findByLabelText("Message FELI"), "How much did I sell last week?{Enter}");
    const list = await screen.findByRole("list", { name: "Sources for this answer" });
    expect(within(list).getAllByText("Sales, retail + wholesale").length).toBeGreaterThan(0);
    expect(within(list).getByText("23 to 29 Nov 2026")).toBeInTheDocument();
    expect(within(list).getByRole("link", { name: /Open Sales/ })).toHaveAttribute("href", "/sales?from=2026-11-23");
    expect(within(list).getByText(/As of/)).toBeInTheDocument();
    expect(within(list).getAllByRole("link")).toHaveLength(1);
    expect(screen.getByText(/FELI didn't use Customers \(switched off in What FELI can see\)/)).toBeInTheDocument();
  });

  it("only links sources to app pages", () => {
    expect(sourceLink("/store/wholesale/buyers?status=pending")).toBe("/store/wholesale/buyers?status=pending");
    expect(sourceLink("//evil.example")).toBeNull();
    expect(sourceLink("/admin/users")).toBeNull();
    expect(sourceLink(undefined)).toBeNull();
    expect(sourceRange({ from: "2026-10-28T00:00:00Z", to: "2026-11-03T00:00:00Z", generatedAt: "" })).toBe("28 Oct to 3 Nov 2026");
  });
});

describe("what FELI can see", () => {
  it("the owner switches areas and saves only the changes", async () => {
    const user = userEvent.setup();
    let areas = AREAS.map((a) => ({ ...a }));
    fb.handlers["GET /feli/data-access"] = () => [200, { areas, canEdit: true, contactDetailsShared: false, updatedAt: null }];
    fb.handlers["PUT /feli/data-access"] = (body) => {
      const set = (body as { areas: Record<string, boolean> }).areas;
      areas = areas.map((a) => (a.key in set ? { ...a, enabled: set[a.key]!, active: set[a.key]!, reason: set[a.key] ? null : "switched_off" } : a));
      return [200, { message: "FELI's data settings are saved.", areas, canEdit: true, contactDetailsShared: false, updatedAt: "2026-12-01T10:00:00Z" }];
    };
    renderApp("/feli/data-access");
    expect(await screen.findByText(/never shared with FELI/)).toBeInTheDocument();
    await user.click(screen.getByRole("switch", { name: "Let FELI use Wallet" }));
    await user.click(screen.getByRole("switch", { name: "Let FELI use Customers" }));
    await user.click(screen.getByRole("button", { name: "Save data settings" }));
    await waitFor(() => expect(last("PUT /feli/data-access")?.body).toEqual({ areas: { wallet: false, customers: true } }));
    expect(await screen.findByText("FELI's data settings are saved.")).toBeInTheDocument();
  });

  it("open invoices, project names and the team list have their own switches (security review L18)", async () => {
    const user = userEvent.setup();
    const extra = [
      { key: "invoices", label: "Invoices", description: "Open invoices: number, client name, total and status.", enabled: true, allowedForYou: true, active: true, reason: null },
      { key: "projects", label: "Projects", description: "Names of active projects.", enabled: true, allowedForYou: true, active: true, reason: null },
      { key: "team", label: "Team", description: "Your team members' names and roles.", enabled: true, allowedForYou: true, active: true, reason: null },
    ];
    fb.handlers["GET /feli/data-access"] = () => [200, { areas: [...AREAS, ...extra], canEdit: true, contactDetailsShared: false, updatedAt: null }];
    fb.handlers["PUT /feli/data-access"] = () => [200, { message: "FELI's data settings are saved.", areas: [...AREAS, ...extra], canEdit: true, contactDetailsShared: false, updatedAt: null }];
    renderApp("/feli/data-access");
    for (const name of ["Invoices", "Projects", "Team"]) await user.click(await screen.findByRole("switch", { name: `Let FELI use ${name}` }));
    await user.click(screen.getByRole("button", { name: "Save data settings" }));
    await waitFor(() => expect(last("PUT /feli/data-access")?.body).toEqual({ areas: { invoices: false, projects: false, team: false } }));
  });

  it("a team member sees what applies to them, without switches", async () => {
    fb.handlers["GET /feli/data-access"] = () => [200, { areas: [{ ...AREAS[1], allowedForYou: false, active: false, reason: "no_permission" }, AREAS[0]], canEdit: false, contactDetailsShared: false, updatedAt: null }];
    renderApp("/feli/data-access");
    expect(await screen.findByText("Not in your role")).toBeInTheDocument();
    expect(screen.getByText(/Only the business owner can change these/)).toBeInTheDocument();
    expect(screen.queryByRole("switch")).toBeNull();
    expect(screen.queryByRole("button", { name: "Save data settings" })).toBeNull();
  });
});

describe("action history", () => {
  it("lists activity with outcomes and filters by kind", async () => {
    const user = userEvent.setup();
    fb.handlers["GET /feli/audit"] = (_b, _h, url) => {
      const kind = (url as URL).searchParams.get("kind");
      const entries = [
        { id: "a1", kind: "action", user: { id: "u1", name: "Ada" }, question: "Draft an invoice for Tunde", areas: [], action: { name: "create_invoice", label: "Draft an invoice" }, outcome: "done", result: { kind: "invoice", id: "i1", label: "INV-0042", link: "/invoices/i1" }, createdAt: "2026-12-01T09:00:00Z" },
        { id: "a2", kind: "data_access", user: { id: "u2", name: "Bola" }, question: "How much did I sell?", areas: ["sales", "bisupplynet"], action: null, outcome: "answered", result: null, createdAt: "2026-12-01T08:00:00Z" },
      ].filter((e) => !kind || e.kind === kind);
      return [200, { entries, total: entries.length, page: 1, limit: 20, totalPages: 1, scope: "business" }];
    };
    renderApp("/feli/history");
    const list = await screen.findByRole("list", { name: "FELI activity" });
    expect(within(list).getByText("Draft an invoice")).toBeInTheDocument();
    expect(within(list).getByText("Done")).toBeInTheDocument();
    expect(within(list).getByRole("link", { name: "INV-0042" })).toHaveAttribute("href", "/invoices/i1");
    expect(within(list).getByText("BiSupplyNet")).toBeInTheDocument();
    expect(within(list).getByText(/Bola/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Actions" }));
    await waitFor(() => expect(within(screen.getByRole("list", { name: "FELI activity" })).queryByText("How much did I sell?")).toBeNull());
  });

  it("shows a friendly message when nothing is recorded yet", async () => {
    fb.handlers["GET /feli/audit"] = () => [200, { entries: [], total: 0, page: 1, limit: 20, totalPages: 1, scope: "mine" }];
    renderApp("/feli/history");
    expect(await screen.findByText("No FELI activity yet")).toBeInTheDocument();
  });
});
