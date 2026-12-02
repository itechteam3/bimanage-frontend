import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PackageCard, PackageCompareTable, StartupPackageGrid } from "./StartupPackages";
import { STARTUP_PACKAGES_FIXTURE } from "@/test/fixtures/startupPackages";

const STARTER = STARTUP_PACKAGES_FIXTURE[0]!;
const STANDARD = STARTUP_PACKAGES_FIXTURE[1]!;
const setWidth = (desktop: boolean) =>
  vi.stubGlobal("matchMedia", (q: string) => ({ matches: desktop && q.includes("min-width"), media: q, addEventListener() {}, removeEventListener() {} }));

afterEach(() => vi.unstubAllGlobals());

describe("startup package cards", () => {
  it("phones: 'What's included' starts collapsed and opens with an accessible button", async () => {
    setWidth(false);
    render(<PackageCard pkg={STARTER} />);
    const card = screen.getByRole("region", { name: "Starter package" });
    expect(within(card).getByRole("heading", { name: "Starter" })).toBeInTheDocument();
    expect(within(card).getByText("₦199,999")).toBeInTheDocument();
    expect(within(card).getByText(/once, for 30 days/)).toBeInTheDocument();
    const toggle = within(card).getByRole("button", { name: /what's included/i });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(within(card).queryByText("Inventory")).not.toBeVisible();
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(within(card).getByText("Inventory")).toBeVisible();
  });

  it("desktop: open, grouped by the six areas, with ticks, dashes and partial words", () => {
    setWidth(true);
    render(<PackageCard pkg={STARTER} />);
    expect(screen.getByRole("button", { name: /what's included/i })).toHaveAttribute("aria-expanded", "true");
    for (const area of ["Start", "Source", "Sell", "Manage", "Understand", "Grow"]) expect(screen.getByText(area)).toBeInTheDocument();
    const invoices = screen.getByText("Invoices").closest("li")!;
    expect(within(invoices).getByText("Not included")).toBeInTheDocument();
    const inventory = screen.getByText("Inventory").closest("li")!;
    expect(within(inventory).getByText("Included")).toBeInTheDocument();
    const store = screen.getByText("Publish your online store").closest("li")!;
    expect(within(store).getByText("Build and preview only")).toBeInTheDocument();
    expect(screen.getByText(/moves to Freemium \(100 credits a day\)/)).toBeInTheDocument();
    // No one-time services are bundled, so none are shown.
    expect(screen.queryByText(/one-time, included/i)).toBeNull();
  });

  it("falls back to the summary when the full list isn't available", () => {
    setWidth(true);
    const { id, name, amount, summary, days } = STANDARD;
    render(<PackageCard pkg={{ id, name, amount, summary, days }} />);
    expect(screen.getByText("Full feature set")).toBeInTheDocument();
    expect(screen.getByText(/full feature list isn't available/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /what's included/i })).toBeNull();
  });

  it("shows one-time inclusions when the server sends them", () => {
    setWidth(true);
    render(<PackageCard pkg={{ ...STARTER, oneTime: [{ key: "setup", label: "Setup call" }] }} />);
    expect(screen.getByText(/one-time, included/i)).toBeInTheDocument();
    expect(screen.getByText("Setup call")).toBeInTheDocument();
  });
});

describe("compare all features", () => {
  it("one row per feature, every package side by side, with text alternatives", () => {
    render(<PackageCompareTable packages={STARTUP_PACKAGES_FIXTURE} />);
    const table = screen.getByRole("table", { name: /features in each startup package/i });
    expect(within(table.querySelector("thead")!).getAllByRole("columnheader").map((c) => c.textContent)).toEqual(["Feature", "Starter₦199,999", "Standard₦299,999", "Premium₦499,999"]);
    const sell = within(table).getByRole("rowheader", { name: "Sell to retailers on BiSupplyNet" }).closest("tr")!;
    expect(within(sell).getAllByText("Not included")).toHaveLength(2);
    expect(within(sell).getAllByText("Included")).toHaveLength(1);
    const after = within(table).getByRole("rowheader", { name: "After 30 days" }).closest("tr")!;
    expect(within(after).getAllByText("Moves to Freemium")).toHaveLength(3);
    expect(screen.getByRole("region", { name: /compare all features/i })).toHaveAttribute("tabindex", "0");
  });

  it("the grid renders an action per card", () => {
    setWidth(true);
    render(<StartupPackageGrid packages={STARTUP_PACKAGES_FIXTURE} action={(p) => <button type="button">Pick {p.name}</button>} />);
    expect(screen.getAllByRole("button", { name: /^pick/i })).toHaveLength(3);
  });
});
