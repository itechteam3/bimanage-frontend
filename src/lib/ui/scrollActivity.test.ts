import { afterEach, describe, expect, it, vi } from "vitest";
import { startScrollActivity } from "./scrollActivity";

describe("scrollbar activity", () => {
  let stop = () => {};
  afterEach(() => {
    stop();
    vi.useRealTimers();
    document.body.innerHTML = "";
  });

  it("marks a scrolling panel for a moment, then clears it", () => {
    vi.useFakeTimers();
    stop = startScrollActivity();
    const panel = document.createElement("div");
    document.body.append(panel);
    panel.dispatchEvent(new Event("scroll"));
    expect(panel.hasAttribute("data-scrolling")).toBe(true);
    vi.advanceTimersByTime(500);
    panel.dispatchEvent(new Event("scroll")); // still scrolling: the timer restarts
    vi.advanceTimersByTime(800);
    expect(panel.hasAttribute("data-scrolling")).toBe(true);
    vi.advanceTimersByTime(200);
    expect(panel.hasAttribute("data-scrolling")).toBe(false);
  });

  it("starts only once and leaves the page itself alone", () => {
    stop = startScrollActivity();
    expect(startScrollActivity()).toBeTypeOf("function");
    document.dispatchEvent(new Event("scroll"));
    expect(document.documentElement.hasAttribute("data-scrolling")).toBe(false);
  });
});
