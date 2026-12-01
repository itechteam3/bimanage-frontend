import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { tokenStore } from "@/lib/auth/tokenStore";
import { serverStatus } from "@/lib/api/serverStatus";
import { installFakeBackend, renderApp, type FakeBackend } from "@/test/fakeBackend";
import { safeInternalLink } from "@/lib/search/api";

// Ctrl+K search (backend #134): GET /search?q= with debounce, keyboard
// navigation, quick links when empty, error and "no results" states.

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

const RESULTS = {
  query: "amina",
  groups: [
    { type: "customers", label: "Customers", items: [{ id: "c1", title: "Amina Yusuf", subtitle: "amina@x.com", link: "/customers/c1" }] },
    {
      type: "orders",
      label: "Sales orders",
      items: [
        { id: "o1", title: "ORD-1024", subtitle: "Amina Yusuf · completed", link: "/orders/o1" },
        { id: "o2", title: "Evil", subtitle: null, link: "https://evil.example/x" },
        { id: "o3", title: "Sneaky", subtitle: null, link: "//evil.example" },
      ],
    },
  ],
  hidden: ["invoices"],
};

async function openWithKeys() {
  const user = userEvent.setup();
  const router = renderApp("/dashboard");
  await screen.findByRole("heading", { level: 1, name: /dashboard$/i });
  await user.keyboard("{Control>}k{/Control}");
  const dialog = await screen.findByRole("dialog", { name: "Search BiManage" });
  return { user, router, dialog };
}

describe("Ctrl+K search", () => {
  it("only follows internal links", () => {
    expect(safeInternalLink("/orders/1")).toBe("/orders/1");
    expect(safeInternalLink("https://evil.example")).toBeNull();
    expect(safeInternalLink("//evil.example")).toBeNull();
    expect(safeInternalLink("javascript:alert(1)")).toBeNull();
    expect(safeInternalLink("/admin/users")).toBeNull();
    expect(safeInternalLink("/inventory/65a1b2c3d4e5f60718293a4b")).toBe("/inventory/products/65a1b2c3d4e5f60718293a4b");
  });

  it("opens with Ctrl+K and shows quick links grouped by area before typing", async () => {
    const { dialog } = await openWithKeys();
    const box = within(dialog).getByRole("combobox");
    expect(box).toHaveFocus();
    const list = within(dialog).getByRole("listbox");
    expect(within(list).getByRole("group", { name: "Sell" })).toBeInTheDocument();
    expect(within(list).getByRole("option", { name: /Online Store/ })).toBeInTheDocument();
    // One character filters the quick links, no server call.
    await userEvent.type(box, "w");
    expect(within(list).getByRole("option", { name: /Wallet/ })).toBeInTheDocument();
    expect(fb.calls.some((c) => c.key === "GET /search")).toBe(false);
  });

  it("searches after 2 characters, moves with the arrows and opens with Enter", async () => {
    let q = "";
    fb.handlers["GET /search"] = (_b, _h, url) => ((q = url.searchParams.get("q") ?? ""), [200, RESULTS]);
    const { user, router, dialog } = await openWithKeys();
    const box = within(dialog).getByRole("combobox");
    await user.type(box, "amina");
    const customer = await within(dialog).findByRole("option", { name: /Amina Yusuf amina@x.com/ });
    expect(q).toBe("amina");
    // Debounced: one request for the whole word.
    expect(fb.calls.filter((c) => c.key === "GET /search")).toHaveLength(1);
    expect(within(dialog).getByRole("group", { name: "Sales orders" })).toBeInTheDocument();
    // External links are never offered.
    expect(within(dialog).queryByRole("option", { name: /Evil|Sneaky/ })).toBeNull();
    expect(customer).toHaveAttribute("aria-selected", "true");
    expect(box).toHaveAttribute("aria-activedescendant", customer.id);
    await user.keyboard("{ArrowDown}");
    const order = within(dialog).getByRole("option", { name: /ORD-1024/ });
    expect(order).toHaveAttribute("aria-selected", "true");
    await user.keyboard("{Enter}");
    await waitFor(() => expect(router.state.location.pathname).toBe("/orders/o1"));
  });

  it("says when nothing matches, and explains a failed search", async () => {
    fb.handlers["GET /search"] = (_b, _h, url) => (url.searchParams.get("q") === "zzzz" ? [200, { query: "zzzz", groups: [], hidden: [] }] : [500, { message: "boom" }]);
    const { user, dialog } = await openWithKeys();
    const box = within(dialog).getByRole("combobox");
    await user.type(box, "zzzz");
    expect(await within(dialog).findByText(/No results for “zzzz”/)).toBeInTheDocument();
    await user.clear(box);
    await user.type(box, "qqqq");
    expect(await within(dialog).findByText(/try again/i)).toBeInTheDocument();
  });

  it("the header search button opens it and Esc closes it", async () => {
    const user = userEvent.setup();
    renderApp("/dashboard");
    await screen.findByRole("heading", { level: 1, name: /dashboard$/i });
    await user.click(screen.getAllByRole("button", { name: /^Search/ })[0]!);
    const dialog = await screen.findByRole("dialog", { name: "Search BiManage" });
    await user.keyboard("{Escape}");
    await waitFor(() => expect(dialog).not.toHaveAttribute("open"));
  });
});
