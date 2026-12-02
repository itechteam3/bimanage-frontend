import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { api, ApiError, UPLOAD_TIMEOUT_MS } from "./client";
import { serverStatus } from "./serverStatus";
import { ServerWakeBanner } from "@/components/feedback/ServerWakeBanner";
import { RouteErrorPage } from "@/components/feedback/RouteErrorPage";
import { reloader } from "@/components/feedback/VersionBanner";
import { reloadForNewVersion } from "@/lib/reloadOnce";
import { queryClient } from "@/App";
import { tokenStore } from "@/lib/auth/tokenStore";

// Launch check 6 (slow 3G / offline, 2 Dec 2026): offline pages waited silently,
// a missing page file swapped BiManage for the browser's "no internet" page, and
// a photo upload was cut off after 30 s on a slow connection.

const setOnline = (online: boolean) => {
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(online);
  window.dispatchEvent(new Event(online ? "online" : "offline"));
};

describe("slow and offline connections", () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  let reloads: number;
  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    serverStatus.set("up");
    tokenStore.clear();
    reloads = 0;
    vi.spyOn(reloader, "reload").mockImplementation(() => void (reloads += 1));
    window.sessionStorage.clear();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("offline: a page's data fails at once (no retries, no 'waking the server')", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    const err = (await api("/dashboard").catch((e) => e)) as ApiError;
    expect(err).toBeInstanceOf(ApiError);
    expect(err.kind).toBe("network");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(serverStatus.get()).toBe("unreachable");
  });

  it("file uploads get minutes, not the usual 30 seconds", async () => {
    vi.useFakeTimers();
    let resolve!: (r: Response) => void;
    fetchMock.mockReturnValue(new Promise<Response>((r) => (resolve = r)));
    const form = new FormData();
    form.append("image", new Blob(["x"]), "p.png");
    const p = api("/inventory/products/p1/image", { method: "POST", body: form });
    await vi.advanceTimersByTimeAsync(100_000);
    const signal = (fetchMock.mock.calls[0]![1] as RequestInit).signal!;
    expect(signal.aborted).toBe(false);
    resolve(new Response("{}", { status: 200, headers: { "content-type": "application/json" } }));
    await expect(p).resolves.toEqual({});
    expect(UPLOAD_TIMEOUT_MS).toBeGreaterThanOrEqual(120_000);
  });

  it("the banner says 'You're offline' while the connection is gone", () => {
    render(<ServerWakeBanner />);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    act(() => setOnline(false));
    expect(screen.getByRole("status")).toHaveTextContent("You're offline");
    act(() => setOnline(true));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("offline, a page file that can't download shows a friendly message (no reload), then opens when back online", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    expect(reloadForNewVersion()).toBe(false);
    const boom = () => {
      throw new TypeError("Failed to fetch dynamically imported module: https://bimanage/assets/CustomersPage-abc.js");
    };
    render(<RouterProvider router={createMemoryRouter([{ path: "/", element: null, loader: boom, errorElement: <RouteErrorPage /> }])} />);
    expect(await screen.findByText("You're offline")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
    expect(reloads).toBe(0);
    act(() => setOnline(true));
    expect(reloads).toBe(1);
  });

  it("saves fail straight away offline instead of waiting silently to send later", () => {
    expect(queryClient.getDefaultOptions().mutations?.networkMode).toBe("always");
  });
});
