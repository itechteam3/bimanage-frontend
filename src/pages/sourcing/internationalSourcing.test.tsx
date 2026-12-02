import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { tokenStore } from "@/lib/auth/tokenStore";
import { serverStatus } from "@/lib/api/serverStatus";
import { installFakeBackend, renderApp, type FakeBackend } from "@/test/fakeBackend";
import { installFakeSockets } from "@/test/fakeSocket";
import { adminSession } from "@/admin/lib/session";

// International sourcing, coming soon: interest sign-ups (public and in the
// app) and the admin list with CSV export.

let fb: FakeBackend;
const last = (key: string) => [...fb.calls].reverse().find((c) => c.key === key);
beforeEach(() => {
  localStorage.clear();
  serverStatus.set("up");
  fb = installFakeBackend();
  installFakeSockets();
  fb.handlers["POST /public/sourcing-interest"] = () => [201, { message: "Thanks. You're on the list, and the BiManage team will contact you when international sourcing opens." }];
});
afterEach(() => {
  vi.restoreAllMocks();
  tokenStore.clear();
  adminSession.clear();
});

async function fill(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText("Business name"), "Lin Packaging Co.");
  await user.type(screen.getByLabelText("Country"), "China");
  await user.click(screen.getByRole("button", { name: "Packaging" }));
}

describe("public page (manufacturers without an account)", () => {
  it("a manufacturer registers interest with consent", async () => {
    const user = userEvent.setup();
    renderApp("/international-sourcing");
    expect(await screen.findByRole("heading", { level: 1, name: "International Manufacturer Hub" })).toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: /Supply products/ }));
    await user.type(screen.getByLabelText("Your name"), "Mei Lin");
    await fill(user);
    await user.type(screen.getByLabelText("Email"), "mei@linpack.com");
    await user.click(screen.getByRole("button", { name: "Register interest" }));
    expect(await screen.findByText("Tick the box so the BiManage team can contact you.")).toBeInTheDocument();
    expect(last("POST /public/sourcing-interest")).toBeUndefined();
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: "Register interest" }));
    await waitFor(() =>
      expect(last("POST /public/sourcing-interest")?.body).toMatchObject({ role: "manufacturer", name: "Mei Lin", business: "Lin Packaging Co.", country: "China", categories: ["packaging"], email: "mei@linpack.com", consent: true })
    );
    expect(await screen.findByText("You're on the list")).toBeInTheDocument();
  });

  it("server field errors land on the right field", async () => {
    const user = userEvent.setup();
    fb.handlers["POST /public/sourcing-interest"] = () => [400, { message: "Please enter a valid email address", field: "email", errors: [{ field: "email", message: "Please enter a valid email address" }] }];
    renderApp("/international-sourcing");
    await user.type(await screen.findByLabelText("Your name"), "Ada");
    await fill(user);
    await user.type(screen.getByLabelText("Email"), "ada@odd.example");
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: "Register interest" }));
    expect(await screen.findByText("Please enter a valid email address")).toBeInTheDocument();
  });
});

describe("in the app", () => {
  it("is in the Source area and linked from Start a Business; name and email come from the account", async () => {
    tokenStore.set("tok");
    fb.handlers["GET /subscriptions/current"] = () => [200, { plan: "standard", status: "active", features: {} }];
    renderApp("/source/international");
    expect(await screen.findByRole("heading", { level: 1, name: "International Manufacturer Hub" })).toBeInTheDocument();
    const nav = screen.getAllByRole("navigation", { name: "Main" })[0]!;
    expect(within(nav).getByRole("link", { name: "International sourcing" })).toHaveAttribute("href", "/source/international");
    expect((screen.getByLabelText("Email") as HTMLInputElement).value).not.toBe("");
  });
});

describe("admin list", () => {
  it("shows sign-ups with counts and filters by side", async () => {
    const user = userEvent.setup();
    adminSession.set();
    fb.handlers["GET /admin/me"] = () => [200, { _id: "a1", name: "Ada", email: "ada@x.com", role: "support", roleLabel: "Support", isActive: true, twoFactorEnabled: true, lastLogin: null, can: ["stats.read", "support.manage"] }];
    fb.handlers["GET /admin/sourcing-interest"] = (_b, _h, url) => {
      const role = (url as URL).searchParams.get("role");
      const rows = [
        { _id: "s1", role: "manufacturer", name: "Mei Lin", business: "Lin Packaging Co.", country: "China", categories: ["packaging"], email: "mei@linpack.com", source: "public", createdAt: "2026-12-01T10:00:00Z" },
        { _id: "s2", role: "importer", name: "Ada Obi", business: "Obi Wholesale", country: "Nigeria", categories: ["fashion"], email: "ada@obi.ng", source: "app", createdAt: "2026-12-01T09:00:00Z" },
      ].filter((r) => !role || r.role === role);
      return [200, { entries: rows, total: rows.length, page: 1, totalPages: 1, counts: { importer: 1, manufacturer: 1, all: 2 } }];
    };
    renderApp("/admin/sourcing-interest");
    expect((await screen.findAllByText("Lin Packaging Co.")).length).toBeGreaterThan(0);
    expect(screen.getByText(/2 sign-ups: 1 importers and 1 manufacturers/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Export CSV/ })).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText("Side"), "importer");
    await waitFor(() => expect(screen.queryAllByText("Lin Packaging Co.")).toHaveLength(0));
    expect(screen.getAllByText("Obi Wholesale").length).toBeGreaterThan(0);
    // CSV export: the admin cookie (credentials + X-Admin-Request), never a token in JS.
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: () => "blob:x", revokeObjectURL: () => undefined }));
    await user.click(screen.getByRole("button", { name: /Export CSV/ }));
    await waitFor(() => expect(fb.calls.some((c) => c.key === "GET /admin/sourcing-interest" && c.credentials === "include" && c.headers["X-Admin-Request"] === "1" && !c.headers.Authorization)).toBe(true));
  });
});
