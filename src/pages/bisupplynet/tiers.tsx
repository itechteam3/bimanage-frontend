import { IconPlus, IconTrash } from "@tabler/icons-react";
import { Button, Field, TextInput } from "@/components/ui";
import { cn } from "@/lib/cn";
import { count, naira } from "@/lib/format";
import type { SupplyQuote, SupplyTier } from "@/lib/bisupplynet/api";
import { MAX_SUPPLY_TIERS, priceRows, type TierDraft, type TierErrors } from "@/lib/bisupplynet/tiers";

// Price tier pieces for BiSupplyNet (backend #126; Figma "Supplier product
// publishing": "PRICE TIERS / Add bulk quantity discounts"): the seller's
// tier editor, the buyer's price table and the live price for a quantity.

/** Up to 5 rows of "from quantity" and "price per unit"; errors show on their row. */
export function SupplyTierEditor({ rows, onChange, errors, unit, moq }: { rows: TierDraft[]; onChange: (r: TierDraft[]) => void; errors: TierErrors; unit: string; moq: number }) {
  const set = (i: number, patch: Partial<TierDraft>) => onChange(rows.map((r, n) => (n === i ? { ...r, ...patch } : r)));
  const u = unit.trim() || "units";
  return (
    <fieldset className="flex min-w-0 flex-col gap-3 rounded-lg bg-surface-pale p-3 lg:p-[14px]">
      <legend className="sr-only">Price tiers</legend>
      <div className="flex flex-col gap-1 px-1">
        <p className="text-field-label uppercase text-ink-secondary">Price tiers</p>
        <p className="text-caption text-ink-muted">
          Cheaper prices for bigger orders. Each tier starts above your minimum order{Number.isFinite(moq) && moq > 0 ? ` (${count(moq)} ${u})` : ""} and costs less per unit than the one before. Up to {MAX_SUPPLY_TIERS}.
        </p>
      </div>
      {rows.length > 0 && (
        <div aria-hidden="true" className="hidden grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,44px)] gap-3 px-3 text-[10px] font-medium uppercase tracking-[0.02em] text-ink-muted md:grid">
          <span>From quantity</span>
          <span>Price per unit (₦)</span>
          <span />
        </div>
      )}
      {rows.length === 0 && <p className="px-1 text-caption text-ink-muted">No tiers yet. Buyers pay your base price at every quantity.</p>}
      <ul aria-label="Price tiers" className="flex flex-col gap-2">
        {rows.map((r, i) => (
          <li key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,44px)] items-start gap-3 rounded-md bg-surface-card p-2">
            <Field label={`Tier ${i + 1}: from quantity`} hideLabel error={errors[`${i}.minQty`]}>
              <TextInput inputMode="numeric" placeholder={String((moq || 1) * 5)} value={r.minQty} onChange={(e) => set(i, { minQty: e.target.value })} />
            </Field>
            <Field label={`Tier ${i + 1}: price per unit`} hideLabel error={errors[`${i}.pricePerUnit`]}>
              <TextInput inputMode="decimal" placeholder="58,000" value={r.pricePerUnit} onChange={(e) => set(i, { pricePerUnit: e.target.value })} />
            </Field>
            <button type="button" onClick={() => onChange(rows.filter((_, n) => n !== i))} aria-label={`Remove tier ${i + 1}`} className="flex size-11 items-center justify-center rounded-md text-ink-muted hover:bg-surface-pale hover:text-danger">
              <IconTrash aria-hidden="true" className="size-5" />
            </button>
          </li>
        ))}
      </ul>
      {errors[""] && (
        <p role="alert" className="px-1 text-caption text-danger">
          {errors[""]}
        </p>
      )}
      {rows.length < MAX_SUPPLY_TIERS ? (
        <Button type="button" variant="tonal" size="md" className="self-start" onClick={() => onChange([...rows, { minQty: "", pricePerUnit: "" }])}>
          <IconPlus aria-hidden="true" className="size-4" /> Add price tier
        </Button>
      ) : (
        <p className="px-1 text-caption text-ink-muted">That's the most tiers a listing can have.</p>
      )}
    </fieldset>
  );
}

/** The buyer's price table: base price from the MOQ, then each tier; the reached row is marked. */
export function SupplyPriceTable({ listing, reached }: { listing: { pricePerUnit: number; minimumOrderQuantity: number; unit: string; priceTiers?: SupplyTier[] }; reached?: number | null }) {
  const rows = priceRows(listing);
  if (rows.length < 2) return null;
  const current = reached === undefined ? undefined : (reached ?? listing.minimumOrderQuantity);
  return (
    <section aria-label="Price tiers" className="min-w-0 rounded-xl bg-surface-pale p-3 lg:p-4">
      <p className="text-caption font-semibold uppercase text-ink-brand">Bulk prices</p>
      <p className="mt-1 text-body-sm text-ink-muted">Order more to pay less per {listing.unit}.</p>
      <table className="mt-3 w-full table-fixed text-body-sm">
        <thead className="sr-only">
          <tr>
            <th scope="col">Quantity</th>
            <th scope="col">Price per {listing.unit}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const on = current === r.minQty;
            return (
              <tr key={r.minQty} aria-current={on ? "true" : undefined} className={cn("border-t border-line-subtle first:border-t-0", on && "bg-surface-card font-semibold")}>
                <td className="break-words py-2 pl-2 pr-3 text-ink-strong">
                  {r.label} {listing.unit}
                  {on && <span className="ml-2 inline-block rounded-full bg-success-bg px-2 text-caption text-success">Your price</span>}
                </td>
                <td className="py-2 pr-2 text-right text-ink-brand">{naira(r.pricePerUnit)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

/**
 * The live price for the chosen quantity, from the quote endpoint: the price
 * per unit, the total, what the tier saves, and "Add 40 more to pay ₦58,000
 * each" with a button that does it.
 */
export function QuoteNote({ quote, unit, loading, failed, onAddMore }: { quote?: SupplyQuote; unit: string; loading: boolean; failed: boolean; onAddMore?: (quantity: number) => void }) {
  if (failed && !quote) return <p role="alert" className="text-body-sm text-danger">We couldn't work out the price for this quantity. Check it and try again.</p>;
  if (!quote) return <p className="text-body-sm text-ink-muted">{loading ? "Working out your price…" : "Enter a quantity to see your price."}</p>;
  const next = quote.nextTier;
  return (
    <div aria-live="polite" className={cn("flex min-w-0 flex-col gap-2 rounded-xl bg-surface-tint-blue px-4 py-3", loading && "opacity-70")}>
      <p className="text-body-sm text-ink-strong">
        <span className="font-semibold">{naira(quote.pricePerUnit)}</span> per {unit} for {count(quote.quantity)} {unit}
        {quote.tierMinQty ? ` (bulk price from ${count(quote.tierMinQty)})` : ""}
      </p>
      {quote.savings > 0 && <p className="text-body-sm font-semibold text-success">You save {naira(quote.savings)} on this order.</p>}
      {next && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <p className="text-body-sm text-ink-strong">
            Add {count(next.moreUnits)} more to pay {naira(next.pricePerUnit)} each.
          </p>
          {onAddMore && (
            <button type="button" onClick={() => onAddMore(next.minQty)} className="min-h-11 text-body-sm font-semibold text-ink-brand hover:underline">
              Order {count(next.minQty)} {unit}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
