import { useState, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { IconAlertTriangle, IconCircleCheck, IconPackage, IconPackageImport } from "@tabler/icons-react";
import { Button, ButtonLink, Dialog, Field, TextInput } from "@/components/ui";
import { Panel } from "@/components/page/Blocks";
import { StateCard } from "@/components/page/StateCard";
import { ErrorNote } from "@/components/feedback/ErrorNote";
import { ChannelPricingEditor, channelsFrom, draftFrom, type ChannelDraft } from "@/components/inventory/ChannelPricing";
import { ApiError } from "@/lib/api/client";
import { useCan } from "@/lib/auth/useCan";
import { cn } from "@/lib/cn";
import { count, naira } from "@/lib/format";
import { useLeaveGuard } from "@/lib/nav/useLeaveGuard";
import { useSellingChannels } from "@/lib/workspace/channels";
import { alreadyReceived, useOrder, useReceiveOrder, type OrderDetail, type ReceiveResult } from "@/lib/bisupplynet/api";
import { FactsPanel, Heading, Intro, Loading, PermissionCard, RecordRows, dateTime } from "./shared";
import { receivable } from "./OrderPages";

// Receive and allocate stock (Figma "BiSupplyNet Expansion / Receive and
// allocate stock", 4338:869; backend #121 POST /bisupplynet/orders/:id/receive).
// A delivered order goes into the buyer's inventory once: the quantity
// accepted becomes stock at the unit price paid as its cost. Retail and
// wholesale sell from that one shared stock balance; the product's channel
// prices can be set in the same step. Missing or damaged goods are reported
// through the order's problem report (dispute); only what was accepted is added.

const units = (n: number, unit: string | null) => `${count(n)} ${unit ?? (n === 1 ? "unit" : "units")}`;
const num = (v: string) => Number(String(v).replace(/[₦,\s]/g, ""));
const messageLink = (d: OrderDetail) => (d.conversationId ? `/messages/${d.conversationId}` : "/messages");

export function ReceiveStockPage() {
  const { id = "" } = useParams();
  const order = useOrder(id);
  const canStock = useCan("manageInventory");
  if (!canStock) return <PermissionCard what="add stock to your inventory" />;
  if (order.isLoading) return <Loading label="Loading your order…" />;
  if (!order.data) return <ErrorNote error={order.error ?? true} fallback="We couldn't load this order." onRetry={() => void order.refetch()} />;
  return <ReceiveStock d={order.data} />;
}

type Mode = "set" | "keep";

function ReceiveStock({ d }: { d: OrderDetail }) {
  const o = d.order;
  const unit = d.product.unit;
  const receive = useReceiveOrder(o._id);
  const channels = useSellingChannels();
  const wholesaleSetUp = (channels.data?.channels.wholesale.status ?? "available") !== "available";
  const [accepted, setAccepted] = useState(String(o.quantity));
  const [acceptedError, setAcceptedError] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("set");
  const [draft, setDraft] = useState<ChannelDraft>(() => draftFrom());
  const [retailPrice, setRetailPrice] = useState("");
  const [retailError, setRetailError] = useState<string | null>(null);
  const [channelErrors, setChannelErrors] = useState<Record<string, string>>({});
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [result, setResult] = useState<ReceiveResult | null>(null);
  const [already, setAlready] = useState<{ productId: string | null } | null>(null);
  const [touched, setTouched] = useState(false);
  const guard = useLeaveGuard(touched && !result && !already);

  const ordered = o.quantity;
  const n = accepted.trim() === "" ? NaN : num(accepted);
  const short = Number.isInteger(n) && n >= 0 && n <= ordered ? ordered - n : 0;
  const canReport = d.allowedActions.includes("dispute");
  const touch = () => setTouched(true);

  const check = () => {
    let ok = true;
    setAcceptedError(null);
    setRetailError(null);
    setChannelErrors({});
    if (!Number.isInteger(n) || n < 0) {
      setAcceptedError("Enter the number of units you accepted as a whole number.");
      ok = false;
    } else if (n > ordered) {
      setAcceptedError(`You ordered ${count(ordered)}, so you can accept up to ${count(ordered)}.`);
      ok = false;
    } else if (n === 0) {
      setAcceptedError("Nothing to add. If none of the goods arrived in good condition, report a problem on the order instead.");
      ok = false;
    }
    if (mode === "set") {
      if (!draft.retailEnabled && !draft.wholesaleEnabled) {
        setChannelErrors({ channels: "Choose at least one channel for this product: retail, wholesale or both." });
        ok = false;
      }
      if (draft.retailEnabled && !(num(retailPrice) > 0)) {
        setRetailError("Retail price must be greater than zero.");
        ok = false;
      }
    }
    return ok;
  };

  const go = async () => {
    setError(null);
    try {
      const body = mode === "set" ? { acceptedQuantity: n, channels: channelsFrom(draft, num(retailPrice) || undefined) } : { acceptedQuantity: n };
      const res = await receive.mutateAsync(body);
      setConfirming(false);
      guard.allow();
      setResult(res);
    } catch (err) {
      setConfirming(false);
      const done = alreadyReceived(err);
      if (done) {
        guard.allow();
        setAlready(done);
        return;
      }
      const data = err instanceof ApiError ? (err.data as { field?: string; errors?: Array<{ field: string; message: string }> }) : undefined;
      const field = data?.field ?? "";
      const message = err instanceof Error ? err.message : "";
      if (field === "acceptedQuantity") setAcceptedError(message);
      else if (field === "sellingPrice" || field === "channels.retail.price") setRetailError(message);
      else if (field.startsWith("channels")) {
        const out: Record<string, string> = {};
        for (const e of data?.errors ?? [{ field, message }]) {
          if (e.field === "channels.retail.price") setRetailError(e.message);
          else out[e.field] ??= e.message;
        }
        setChannelErrors(out);
      } else setError(err);
    }
  };

  const header = (
    <>
      <Heading
        title={`Goods received • ${o.trackingNo}`}
        subtitle="Confirm delivered goods and allocate accepted quantities to shared inventory."
        action={
          d.allowedActions.includes("message") ? (
            <ButtonLink to={messageLink(d)} size="md">
              Contact supplier
            </ButtonLink>
          ) : undefined
        }
      />
      <Intro>Check quantities and condition before confirming receipt.</Intro>
    </>
  );

  if (d.role !== "buyer") {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <StateCard
          label="Only the buyer receives stock"
          icon={<IconPackage className="size-5" />}
          eyebrow="Receiving stock"
          title="The buying business adds these goods to its inventory"
          body="You sold this order, so there's nothing to receive here. Keep the order status up to date for the buyer."
          rows={[]}
          actions={<ButtonLink to={`/bisupplynet/orders/${o._id}`} size="md" variant="outlined">Back to the order</ButtonLink>}
        />
      </div>
    );
  }

  if (result || already) {
    const productId = result?.product._id ?? already?.productId ?? null;
    return (
      <div className="flex flex-col gap-6">
        {header}
        <StateCard
          label={result ? "Stock added" : "Already in your inventory"}
          icon={<IconCircleCheck className="size-5" />}
          eyebrow="Shared inventory"
          title={result ? "Stock added to your inventory" : "This order is already in your inventory"}
          body={result ? result.message : "Goods from an order can be added once. Change the stock or prices from the product in Inventory."}
          rows={
            result
              ? [
                  ["Received", units(result.receivedQuantity, unit)],
                  ...(result.shortBy > 0 ? ([["Not accepted", units(result.shortBy, unit)]] as Array<[string, ReactNode]>) : []),
                  ["Cost per unit", naira(result.product.costPrice ?? o.pricePerUnit)],
                  ["Stock now", units(result.product.stockQuantity, unit)],
                ]
              : []
          }
          actions={
            <div className="flex flex-col gap-3 md:flex-row md:flex-wrap">
              {productId && <ButtonLink to={`/inventory/products/${productId}`} size="md">View in inventory</ButtonLink>}
              {result && result.shortBy > 0 && canReport && (
                <ButtonLink to={`/bisupplynet/orders/${o._id}/dispute`} size="md" variant="outlined">
                  Report missing or damaged goods
                </ButtonLink>
              )}
              <ButtonLink to={`/bisupplynet/orders/${o._id}`} size="md" variant="outlined">
                Back to the order
              </ButtonLink>
            </div>
          }
        />
      </div>
    );
  }

  if (!receivable(o)) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <StateCard
          label="Not delivered yet"
          icon={<IconPackage className="size-5" />}
          eyebrow="Receiving stock"
          title="Add the goods once they're delivered"
          body="You can add this order to your inventory after the supplier marks it delivered or you confirm delivery."
          rows={[["Order status", d.timeline.at(-1)?.label ?? "In progress"]]}
          actions={<ButtonLink to={`/bisupplynet/orders/${o._id}`} size="md" variant="outlined">Back to the order</ButtonLink>}
        />
      </div>
    );
  }

  // Milestones: what happened (from the API), then the receiving steps.
  const done = d.timeline.map((t) => ({ key: `${t.status}-${t.at}`, cells: [dateTime(t.at), t.label, t.status === "payment_confirmed" ? naira(o.totalAmount) : "", "Done"] as [ReactNode, ReactNode, ReactNode, ReactNode] }));
  const steps = [
    { key: "inspect", cells: ["Inspect goods", "Check quantities and condition", "Accept or report an issue", "Next"] as [ReactNode, ReactNode, ReactNode, ReactNode] },
    { key: "stock", cells: ["After confirmation", "Update shared inventory", "Retail and wholesale channels", "Stock updated"] as [ReactNode, ReactNode, ReactNode, ReactNode] },
  ];

  return (
    <div className="flex flex-col gap-6">
      {guard.dialog}
      {header}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,2.3fr)_minmax(0,1fr)]">
        <form
          noValidate
          className="flex min-w-0 flex-col gap-5"
          onSubmit={(ev) => {
            ev.preventDefault();
            if (check()) setConfirming(true);
          }}
        >
          <Panel title="Goods receipt and stock allocation" subtitle="Check what arrived, then add the accepted quantity to your shared inventory.">
            <RecordRows label="Receiving steps" rows={[...done, ...steps]} />

            <section aria-labelledby="receive-lines" className="mt-6 flex min-w-0 flex-col gap-4">
              <h3 id="receive-lines" className="text-card-heading text-ink-strong">
                Received quantity
              </h3>
              <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 rounded-xl border border-line-card p-4 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] md:items-start">
                <div className="flex min-w-0 items-center gap-3">
                  {d.product.image ? <img src={d.product.image} alt="" className="size-12 shrink-0 rounded-md object-cover" /> : <span aria-hidden="true" className="flex size-12 shrink-0 items-center justify-center rounded-md bg-surface-tint-blue text-ink-brand"><IconPackageImport className="size-6" /></span>}
                  <div className="min-w-0">
                    <p className="break-words font-semibold text-ink-strong">{d.product.name}</p>
                    <p className="text-body-sm text-ink-muted">
                      Ordered {units(ordered, unit)} • {naira(o.pricePerUnit)} each
                    </p>
                  </div>
                </div>
                <Field label="Received in good condition" required error={acceptedError ?? undefined} hint={`Up to ${units(ordered, unit)}`}>
                  <TextInput
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={ordered}
                    step={1}
                    value={accepted}
                    onChange={(e) => {
                      setAccepted(e.target.value);
                      setAcceptedError(null);
                      touch();
                    }}
                  />
                </Field>
              </div>
              {short > 0 && (
                <div role="note" aria-label="Discrepancy" className="flex min-w-0 gap-3 rounded-xl bg-surface-tint-warm px-4 py-3">
                  <IconAlertTriangle aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-warning" />
                  <div className="min-w-0 text-body-sm text-ink-strong">
                    <p className="font-semibold">{units(short, unit)} short of the order</p>
                    <p className="mt-1">
                      Only the {units(n, unit)} you accept are added to your stock.{" "}
                      {canReport ? "Report what was missing or damaged on the order, with photos, so it can be put right." : "Message the supplier about what was missing or damaged."}
                    </p>
                    <Link to={canReport ? `/bisupplynet/orders/${o._id}/dispute` : messageLink(d)} className="mt-1 inline-flex min-h-11 items-center font-semibold text-ink-brand hover:underline">
                      {canReport ? "Report a problem" : "Message the supplier"}
                    </Link>
                  </div>
                </div>
              )}
            </section>

            <section aria-labelledby="receive-allocate" className="mt-6 flex min-w-0 flex-col gap-4">
              <div>
                <h3 id="receive-allocate" className="text-card-heading text-ink-strong">
                  Allocate to your selling channels
                </h3>
                <p className="mt-1 text-body-sm text-ink-muted">Retail and wholesale sell from one shared stock balance, so nothing is split. Units held for open orders stay reserved.</p>
              </div>
              <div role="radiogroup" aria-label="Selling prices" className="grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                {(
                  [
                    ["set", "Set where it sells now", "Choose retail, wholesale or both, with their prices."],
                    ["keep", "Keep my current prices", "If it's new to your inventory, it starts in retail at the price you paid until you change it."],
                  ] as Array<[Mode, string, string]>
                ).map(([value, title, hint]) => (
                  <label key={value} className={cn("flex min-w-0 cursor-pointer items-start gap-3 rounded-xl border p-3", mode === value ? "border-brand-navy bg-surface-tint-blue" : "border-line-card")}>
                    <input
                      type="radio"
                      name="receive-mode"
                      value={value}
                      checked={mode === value}
                      onChange={() => {
                        setMode(value);
                        touch();
                      }}
                      className="mt-1 size-4 shrink-0 accent-brand-navy"
                    />
                    <span className="min-w-0">
                      <span className="block font-semibold text-ink-strong">{title}</span>
                      <span className="block text-caption text-ink-muted">{hint}</span>
                    </span>
                  </label>
                ))}
              </div>
              {mode === "set" && (
                <ChannelPricingEditor
                  value={draft}
                  onChange={(v) => {
                    setDraft(v);
                    setChannelErrors({});
                    touch();
                  }}
                  errors={channelErrors}
                  wholesaleAvailable={wholesaleSetUp}
                  retailPriceField={
                    <Field label="Retail price (₦)" required error={retailError ?? undefined} hint={`You paid ${naira(o.pricePerUnit)} per ${unit ?? "unit"}`}>
                      <TextInput
                        inputMode="decimal"
                        placeholder="Your selling price"
                        value={retailPrice}
                        onChange={(e) => {
                          setRetailPrice(e.target.value);
                          setRetailError(null);
                          touch();
                        }}
                      />
                    </Field>
                  }
                />
              )}
            </section>
          </Panel>
          <ErrorNote error={error} fallback="We couldn't add these goods to your inventory. Please try again." />
          <Button type="submit" className="md:self-end md:px-10">
            Review received stock
          </Button>
        </form>
        <div className="flex min-w-0 flex-col gap-5">
          <FactsPanel
            title="Receiving details"
            items={[
              ["Supplier", d.seller?.businessName ?? "Your supplier"],
              ["Buyer protection", d.escrow.status === "held" ? `${d.escrow.moneyState} • ${naira(d.escrow.heldAmount)} held` : d.escrow.moneyState],
              ["Ordered quantity", units(ordered, unit)],
              ["Receiving actions", canReport ? "Add to inventory • Report issue • Message" : "Add to inventory • Message"],
            ]}
          />
          <section className="min-w-0 rounded-2xl border border-line-card bg-surface-card p-4 shadow-card">
            <h2 className="text-body-lg font-semibold text-ink-brand">Goods receipt protection</h2>
            {d.allowedActions.includes("confirm_delivery") ? (
              <div className="mt-3 rounded-xl bg-surface-tint-blue p-3">
                <p className="font-semibold text-ink-brand">Payment still in escrow</p>
                <p className="text-body-sm text-ink-muted">Adding stock doesn't release the payment. Confirm delivery separately once you're happy with the goods.</p>
                <Link to={`/bisupplynet/orders/${o._id}/confirm`} className="mt-1 inline-flex min-h-11 items-center text-body-sm font-semibold text-ink-brand hover:underline">
                  Confirm delivery
                </Link>
              </div>
            ) : (
              <div className="mt-3 rounded-xl bg-surface-tint-blue p-3">
                <p className="font-semibold text-ink-brand">Supplier order update</p>
                <p className="text-body-sm text-ink-muted">The supplier keeps the fulfilment status current.</p>
              </div>
            )}
            <div className="mt-3 rounded-xl bg-success-bg p-3">
              <p className="font-semibold text-success">Order protection terms</p>
              <p className="text-body-sm text-ink-muted">If goods are missing or damaged, report a problem on the order within 7 days of delivery.</p>
            </div>
            <p className="mt-3 text-caption text-ink-muted">Add stock only after checking the delivered goods. Each order can be added once.</p>
          </section>
        </div>
      </div>
      <Dialog
        open={confirming}
        onClose={() => (receive.isPending ? undefined : setConfirming(false))}
        dismissible={!receive.isPending}
        icon={<IconPackageImport className="size-7" />}
        title={`Add ${units(Number.isInteger(n) ? n : 0, unit)} to your inventory?`}
        description={`At ${naira(o.pricePerUnit)} each, the price you paid.${short > 0 ? ` ${units(short, unit)} won't be added.` : ""} Both your selling channels use this one stock balance. You can add an order's goods only once.`}
        actions={
          <>
            <Button variant="outlined" disabled={receive.isPending} onClick={() => setConfirming(false)}>
              Check again
            </Button>
            <Button loading={receive.isPending} loadingText="Adding…" onClick={() => void go()}>
              Add to inventory
            </Button>
          </>
        }
      />
    </div>
  );
}
