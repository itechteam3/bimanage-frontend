import { afterEach, describe, expect, it, vi } from "vitest";
import { browser, installPaystackReturnGuard } from "./api";

// Back from Paystack must never leave "Opening Paystack…" stuck on screen.

const show = (persisted: boolean) => {
  const e = new Event("pageshow") as PageTransitionEvent;
  Object.defineProperty(e, "persisted", { value: persisted });
  window.dispatchEvent(e);
};

afterEach(() => {
  sessionStorage.clear();
  vi.restoreAllMocks();
});

describe("leaving for Paystack", () => {
  it("refuses a link that isn't Paystack with a friendly error (so the button comes back)", () => {
    const assign = vi.fn();
    vi.spyOn(window, "location", "get").mockReturnValue({ ...window.location, assign } as Location);
    expect(() => browser.go("https://evil.example/pay")).toThrow(/couldn't open the payment page/);
    expect(assign).not.toHaveBeenCalled();
    expect(sessionStorage.getItem("bimanage.leftForPaystack")).toBeNull();
  });

  it("marks the tab before opening Paystack", () => {
    const assign = vi.fn();
    vi.spyOn(window, "location", "get").mockReturnValue({ ...window.location, assign } as Location);
    browser.go("https://checkout.paystack.com/abc123");
    expect(assign).toHaveBeenCalledWith("https://checkout.paystack.com/abc123");
    expect(sessionStorage.getItem("bimanage.leftForPaystack")).toBe("1");
  });
});

describe("coming back with Back", () => {
  it("a page restored from the back/forward cache after Paystack loads fresh", () => {
    const reload = vi.fn();
    const off = installPaystackReturnGuard(window, reload);
    sessionStorage.setItem("bimanage.leftForPaystack", "1");
    show(true);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem("bimanage.leftForPaystack")).toBeNull();
    off();
  });

  it("normal page loads, and restores that never went to Paystack, are left alone", () => {
    const reload = vi.fn();
    const off = installPaystackReturnGuard(window, reload);
    show(true); // restored, but we never left for Paystack
    sessionStorage.setItem("bimanage.leftForPaystack", "1");
    show(false); // a normal fresh load (e.g. Paystack's return URL) just clears the mark
    expect(reload).not.toHaveBeenCalled();
    expect(sessionStorage.getItem("bimanage.leftForPaystack")).toBeNull();
    off();
  });
});
