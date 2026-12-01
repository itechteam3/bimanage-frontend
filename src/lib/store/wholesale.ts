import { useSyncExternalStore } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError, type RequestOptions } from "@/lib/api/client";
import type { VolumeTier } from "./channels";

// Wholesale portal (backend #124 buyers, #125 checkout). Trade buyers sign in
// with an emailed code; their token (audience "bimanage-wholesale-buyer") is
// kept per store and is never the business owner's session token. Prices,
// minimums and totals always come from the API; the cart's own checks only
// give buyers a friendly message before the server prices the order.

// ── Buyer session (separate from the owner's tokenStore) ───────────────────

const TOKEN_KEY = (slug: string) => `bimanage.wholesale.${slug}.token`;
const CART_KEY = (slug: string) => `bimanage.wholesale.${slug}.cart`;
const APPLIED_KEY = (slug: string) => `bimanage.wholesale.${slug}.applied`;
const PAYING_KEY = (slug: string) => `bimanage.wholesale.${slug}.paying`;

// localStorage is the source of truth; memory is only used once storage refuses.
const memory = new Map<string, string>();
let storageOk = true;
const read = (key: string): string | null => {
  if (!storageOk) return memory.get(key) ?? null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return memory.get(key) ?? null;
  }
};
const write = (key: string, value: string | null) => {
  if (value === null) memory.delete(key);
  else memory.set(key, value);
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
    storageOk = true;
  } catch {
    storageOk = false; /* private mode: this page only */
  }
};

export const buyerSession = {
  get: (slug: string) => read(TOKEN_KEY(slug)),
  set: (slug: string, token: string) => write(TOKEN_KEY(slug), token),
  clear: (slug: string) => write(TOKEN_KEY(slug), null),
};

/** The email this browser applied with (shows "Application pending" later). */
export const appliedStore = {
  get: (slug: string) => read(APPLIED_KEY(slug)),
  set: (slug: string, email: string) => write(APPLIED_KEY(slug), email),
  clear: (slug: string) => write(APPLIED_KEY(slug), null),
};

/** The order being paid on Paystack, so the return page knows it was wholesale. */
export interface PayingOrder {
  reference: string;
  trackingNo: string;
  email: string;
}
export const payingStore = {
  get(slug: string): PayingOrder | null {
    try {
      const v = JSON.parse(read(PAYING_KEY(slug)) ?? "null") as PayingOrder | null;
      return v && typeof v.reference === "string" ? v : null;
    } catch {
      return null;
    }
  },
  set: (slug: string, o: PayingOrder) => write(PAYING_KEY(slug), JSON.stringify(o)),
  clear: (slug: string) => write(PAYING_KEY(slug), null),
};

/** A call as the trade buyer: their token only, and a 401 never signs the owner out. */
function buyerApi<T>(slug: string, path: string, opts: RequestOptions = {}) {
  const token = buyerSession.get(slug);
  return api<T>(path, { ...opts, auth: false, quiet401: true, ...(token ? { token } : {}) });
}

export const errorCode = (err: unknown) => (err instanceof ApiError ? (err.data as { code?: string }).code : undefined);

// ── Types ──────────────────────────────────────────────────────────────────

export type BuyerStatus = "pending" | "approved" | "invited" | "rejected" | "revoked";

export interface PortalBuyer {
  id: string;
  businessName: string;
  contactName: string | null;
  email: string;
  status: BuyerStatus;
}

export interface PortalInfo {
  storeName: string;
  access: "approval" | "invite";
  buyerMessage: string;
  moq: number | null;
  casePack: number | null;
  minOrderValue: number | null;
  buyer: PortalBuyer | null;
}

export interface WholesaleProduct {
  _id: string;
  name: string;
  images: string[];
  category: string | null;
  description: string | null;
  moq: number | null;
  casePack: number | null;
  inStock: boolean;
  pricesHidden: boolean;
  unitPrice?: number | null;
  tiers?: VolumeTier[];
  fromPrice?: number | null;
}

export interface QuoteProblem {
  productId?: string;
  message: string;
  code?: string;
  available?: number;
  minOrderValue?: number;
}
export interface WholesaleQuote {
  lines: Array<{ productId: string; name: string; quantity: number; cases: number | null; unitPrice: number; total: number }>;
  subtotal: number;
  deliveryFee: number;
  total: number;
  units: number;
  problems: QuoteProblem[];
  ok: boolean;
}

export interface CheckoutInput {
  items: Array<{ productId: string; quantity: number }>;
  customerPhone?: string;
  deliveryAddress: string;
  city?: string;
  state?: string;
  notes?: string;
}

// ── Public portal ──────────────────────────────────────────────────────────

export const wholesaleKeys = {
  portal: (slug: string) => ["wholesale", slug, "portal"] as const,
  products: (slug: string) => ["wholesale", slug, "products"] as const,
  quote: (slug: string, items: unknown) => ["wholesale", slug, "quote", items] as const,
  buyers: (status: string) => ["store", "wholesale", "buyers", status] as const,
};

/** Portal info, or null when the store has no open wholesale portal. */
export const useWholesalePortal = (slug: string) =>
  useQuery({
    queryKey: wholesaleKeys.portal(slug),
    queryFn: async () => {
      try {
        return await buyerApi<PortalInfo>(slug, `/store/${encodeURIComponent(slug)}/wholesale`);
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) return null;
        throw err;
      }
    },
  });

export const useWholesaleProducts = (slug: string, enabled = true) =>
  useQuery({
    queryKey: wholesaleKeys.products(slug),
    queryFn: () => buyerApi<{ approved: boolean; products: WholesaleProduct[] }>(slug, `/store/${encodeURIComponent(slug)}/wholesale/products`),
    enabled,
  });

export interface ApplyInput {
  businessName: string;
  contactName?: string;
  email: string;
  phone?: string;
  address?: string;
  cacNumber?: string;
  note?: string;
}
export const applyForWholesale = (slug: string, body: ApplyInput) => buyerApi<{ message: string }>(slug, `/store/${encodeURIComponent(slug)}/wholesale/apply`, { method: "POST", body });
export const requestWholesaleCode = (slug: string, email: string) => buyerApi<{ message: string }>(slug, `/store/${encodeURIComponent(slug)}/wholesale/code`, { method: "POST", body: { email } });
export const verifyWholesaleCode = (slug: string, email: string, code: string) =>
  api<{ token: string; buyer: PortalBuyer; expiresInDays: number }>(`/store/${encodeURIComponent(slug)}/wholesale/verify`, { method: "POST", auth: false, quiet401: true, body: { email, code } });

/** Sign the buyer in or out and refresh what they can see. */
export function useBuyerSignIn(slug: string) {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: ["wholesale", slug] });
  return {
    signIn: async (token: string) => {
      buyerSession.set(slug, token);
      appliedStore.clear(slug);
      await refresh();
    },
    signOut: async () => {
      buyerSession.clear(slug);
      await refresh();
    },
  };
}

export const quoteWholesale = (slug: string, items: CartLine[]) =>
  buyerApi<WholesaleQuote>(slug, `/store-orders/${encodeURIComponent(slug)}/wholesale/quote`, { method: "POST", body: { items: items.map(({ productId, quantity }) => ({ productId, quantity })) } });

export const useWholesaleQuote = (slug: string, items: CartLine[], enabled: boolean) =>
  useQuery({
    queryKey: wholesaleKeys.quote(slug, items.map((i) => [i.productId, i.quantity])),
    queryFn: () => quoteWholesale(slug, items),
    enabled: enabled && items.length > 0,
    staleTime: 0,
  });

export const checkoutWholesale = (slug: string, body: CheckoutInput) =>
  buyerApi<{ order: { trackingNo: string; total: number; customerEmail: string }; authorizationUrl: string; reference: string }>(slug, `/store-orders/${encodeURIComponent(slug)}/wholesale/checkout`, { method: "POST", body });

// ── Cart (this browser, per store) ─────────────────────────────────────────

export interface CartLine {
  productId: string;
  quantity: number;
  name: string;
}

const listeners = new Set<() => void>();
const cartCache = new Map<string, { raw: string | null; lines: CartLine[] }>();

function readCart(slug: string): CartLine[] {
  const raw = read(CART_KEY(slug));
  const hit = cartCache.get(slug);
  if (hit && hit.raw === raw) return hit.lines;
  let lines: CartLine[] = [];
  try {
    const v = JSON.parse(raw ?? "[]");
    if (Array.isArray(v)) lines = v.filter((l) => l && typeof l.productId === "string" && Number.isInteger(l.quantity) && l.quantity > 0).slice(0, 50);
  } catch {
    lines = [];
  }
  cartCache.set(slug, { raw, lines });
  return lines;
}
function writeCart(slug: string, lines: CartLine[]) {
  write(CART_KEY(slug), lines.length ? JSON.stringify(lines) : null);
  listeners.forEach((l) => l());
}

export const wholesaleCart = {
  read: readCart,
  /** Add or change a line (keeps its place); quantity 0 removes it. */
  set(slug: string, line: CartLine) {
    const all = readCart(slug);
    if (line.quantity <= 0) return writeCart(slug, all.filter((l) => l.productId !== line.productId));
    const i = all.findIndex((l) => l.productId === line.productId);
    writeCart(slug, i < 0 ? [...all, line] : all.map((l, n) => (n === i ? line : l)));
  },
  remove: (slug: string, productId: string) => writeCart(slug, readCart(slug).filter((l) => l.productId !== productId)),
  clear: (slug: string) => writeCart(slug, []),
};

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  const onStorage = (e: StorageEvent) => {
    if (e.key?.startsWith("bimanage.wholesale.")) fn();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", onStorage);
  };
};

export function useWholesaleCart(slug: string) {
  const lines = useSyncExternalStore(subscribe, () => readCart(slug));
  return {
    lines,
    units: lines.reduce((s, l) => s + l.quantity, 0),
    set: (line: CartLine) => wholesaleCart.set(slug, line),
    remove: (productId: string) => wholesaleCart.remove(slug, productId),
    clear: () => wholesaleCart.clear(slug),
  };
}

// ── Buying rules (messages only; the server has the final say) ─────────────

export interface Terms {
  moq: number;
  casePack: number | null;
}

/** A product's minimums, with the store's defaults where the product has none. */
export const termsFor = (p: Pick<WholesaleProduct, "moq" | "casePack">, info: Pick<PortalInfo, "moq" | "casePack">): Terms => ({
  moq: p.moq || info.moq || 1,
  casePack: p.casePack || info.casePack || null,
});

/** The smallest quantity that meets both the minimum and the case pack. */
export const firstValidQty = (t: Terms) => (t.casePack ? Math.ceil(t.moq / t.casePack) * t.casePack : t.moq);

/** Why a quantity can't be ordered, in plain words, or null when it's fine. */
export function qtyProblem(name: string, qty: number, t: Terms): string | null {
  if (!Number.isInteger(qty) || qty < 1) return `Enter a whole number of units for ${name}.`;
  if (qty < t.moq) return `${name} needs at least ${t.moq.toLocaleString("en-NG")} units per order.`;
  if (t.casePack && qty % t.casePack !== 0) {
    const down = Math.floor(qty / t.casePack) * t.casePack;
    const up = down + t.casePack;
    return `${name} comes in packs of ${t.casePack}. Try ${down >= t.moq && down > 0 ? `${down.toLocaleString("en-NG")} or ` : ""}${up.toLocaleString("en-NG")} units.`;
  }
  return null;
}

/** Step for the +/- buttons: one case, or one unit. */
export const stepFor = (t: Terms) => t.casePack ?? 1;

// ── Store owner: buyers ────────────────────────────────────────────────────

export interface OwnerBuyer extends PortalBuyer {
  phone: string | null;
  address: string | null;
  cacNumber: string | null;
  note: string | null;
  source: "applied" | "invited";
  reason: string | null;
  createdAt: string;
  decidedAt: string | null;
  lastSignInAt: string | null;
}
export type BuyerCounts = Record<BuyerStatus, number>;

export const useWholesaleBuyers = (status: BuyerStatus | "all") =>
  useQuery({
    queryKey: wholesaleKeys.buyers(status),
    queryFn: () => api<{ buyers: OwnerBuyer[]; counts: BuyerCounts }>("/store/wholesale/buyers", { query: { status: status === "all" ? undefined : status } }),
  });

function useRefreshBuyers() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ["store", "wholesale", "buyers"] });
}

export function useInviteBuyer() {
  const done = useRefreshBuyers();
  return useMutation({
    mutationFn: (body: { email: string; businessName: string; contactName?: string }) => api<{ buyer: PortalBuyer; message: string }>("/store/wholesale/buyers/invite", { method: "POST", body }),
    onSuccess: done,
  });
}

export type BuyerDecision = "approve" | "reject" | "revoke";
export function useDecideBuyer() {
  const done = useRefreshBuyers();
  return useMutation({
    mutationFn: ({ id, action, reason }: { id: string; action: BuyerDecision; reason?: string }) =>
      api<{ buyer: PortalBuyer; message: string }>(`/store/wholesale/buyers/${encodeURIComponent(id)}/${action}`, { method: "PUT", body: reason ? { reason } : {} }),
    onSettled: done,
  });
}
