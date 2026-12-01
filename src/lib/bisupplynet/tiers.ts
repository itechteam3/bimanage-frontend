import { ApiError } from "@/lib/api/client";
import type { SupplyTier } from "./api";

// BiSupplyNet price tiers (backend #126). A listing has a base price per unit
// from its minimum order quantity, and up to 5 cheaper prices for bigger
// orders. The server always picks the price (GET /products/:id/quote); these
// helpers only edit the tiers, check them before saving with the server's own
// rules and messages (src/utils/supplyTiers.js), and put a server message on
// the right tier row.

export const MAX_SUPPLY_TIERS = 5;

export interface TierDraft {
  minQty: string;
  pricePerUnit: string;
}

/** Field keys: "<row>.minQty", "<row>.pricePerUnit", or "" for the whole list. */
export type TierErrors = Record<string, string>;

const num = (v: string) => (v.trim() === "" ? NaN : Number(String(v).replace(/[₦,\s]/g, "")));

export const draftsFrom = (tiers?: SupplyTier[] | null): TierDraft[] => (tiers ?? []).map((t) => ({ minQty: String(t.minQty), pricePerUnit: String(t.pricePerUnit) }));

/** The tiers to send (blank rows left out). */
export const tiersFrom = (rows: TierDraft[]): SupplyTier[] => rows.filter((r) => r.minQty.trim() || r.pricePerUnit.trim()).map((r) => ({ minQty: num(r.minQty), pricePerUnit: num(r.pricePerUnit) }));

/**
 * The server's checks, before saving, with the row each problem belongs to.
 * Returns {} when the tiers are fine.
 */
export function checkTierDrafts(rows: TierDraft[], listing: { pricePerUnit: number; minimumOrderQuantity: number }): TierErrors {
  const out: TierErrors = {};
  const filled = rows.map((r, i) => ({ i, minQty: num(r.minQty), price: num(r.pricePerUnit), blank: !r.minQty.trim() && !r.pricePerUnit.trim() })).filter((r) => !r.blank);
  if (filled.length > MAX_SUPPLY_TIERS) out[""] = `Add up to ${MAX_SUPPLY_TIERS} price tiers.`;
  for (const r of filled) {
    if (!Number.isInteger(r.minQty) || r.minQty < 1) out[`${r.i}.minQty`] = "Each tier needs a whole-number starting quantity.";
    if (!Number.isFinite(r.price) || r.price <= 0) out[`${r.i}.pricePerUnit`] = "Each tier needs a price above zero.";
  }
  if (Object.keys(out).length) return out;
  const moq = listing.minimumOrderQuantity;
  const base = listing.pricePerUnit;
  const sorted = [...filled].sort((a, b) => a.minQty - b.minQty);
  let lastPrice = base;
  sorted.forEach((r, n) => {
    const prev = sorted[n - 1];
    if (prev && r.minQty === prev.minQty) out[`${r.i}.minQty`] ??= `Two tiers start at ${r.minQty}. Give each tier a different quantity.`;
    else if (Number.isFinite(moq) && r.minQty <= moq) out[`${r.i}.minQty`] ??= `Tiers start above your minimum order (${moq}). The base price covers ${moq} and up.`;
    else if (Number.isFinite(lastPrice) && r.price >= lastPrice) out[`${r.i}.pricePerUnit`] ??= n === 0 ? `The tier from ${r.minQty} should cost less per unit than your base price.` : `The tier from ${r.minQty} should cost less per unit than the one before it.`;
    lastPrice = r.price;
  });
  return out;
}

/**
 * A server refusal as tier row errors. Joi answers with "priceTiers.2.minQty";
 * the friendlier checks answer with field "priceTiers" and name the tier by
 * its starting quantity ("The tier from 50 …", "Two tiers start at 50"), or
 * mean the tiers at or below the minimum order. Returns null when the error
 * isn't about the tiers.
 */
export function serverTierErrors(err: unknown, rows: TierDraft[], moq: number): TierErrors | null {
  if (!(err instanceof ApiError)) return null;
  const field = typeof err.data.field === "string" ? err.data.field : "";
  if (!field.startsWith("priceTiers")) return null;
  const message = err.message;
  const path = field.match(/^priceTiers\.(\d+)\.(minQty|pricePerUnit)$/);
  if (path) return { [`${path[1]}.${path[2]}`]: message };
  const quantities = rows.map((r) => num(r.minQty));
  const named = message.match(/(?:tier from|tiers start at) (\d+)/i);
  if (named) {
    const qty = Number(named[1]);
    const at = quantities.lastIndexOf(qty);
    if (at >= 0) return { [`${at}.${/cost less/i.test(message) ? "pricePerUnit" : "minQty"}`]: message };
  }
  if (/above your minimum order/i.test(message)) {
    const at = quantities.findIndex((q) => Number.isFinite(q) && q <= moq);
    if (at >= 0) return { [`${at}.minQty`]: message };
  }
  return { "": message };
}

/** The price table: the base price from the MOQ, then each tier, with the range it covers. */
export function priceRows(listing: { pricePerUnit: number; minimumOrderQuantity: number; unit?: string; priceTiers?: SupplyTier[] }) {
  const tiers = [...(listing.priceTiers ?? [])].sort((a, b) => a.minQty - b.minQty);
  const all = [{ minQty: listing.minimumOrderQuantity, pricePerUnit: listing.pricePerUnit, base: true }, ...tiers.map((t) => ({ ...t, base: false }))];
  const fmt = (n: number) => n.toLocaleString("en-NG");
  return all.map((t, i) => {
    const next = all[i + 1];
    return { ...t, label: next ? `${fmt(t.minQty)} to ${fmt(next.minQty - 1)}` : `${fmt(t.minQty)} and more` };
  });
}

/** The lowest price a listing reaches (its last tier), or null without tiers. */
export const lowestTierPrice = (tiers?: SupplyTier[] | null) => (tiers?.length ? Math.min(...tiers.map((t) => t.pricePerUnit)) : null);
