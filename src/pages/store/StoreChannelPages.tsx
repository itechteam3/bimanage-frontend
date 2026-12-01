import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { IconPlus, IconSearch, IconTrash } from "@tabler/icons-react";
import { Button, ButtonLink, Field, Status, TextArea, TextInput } from "@/components/ui";
import { ChoiceCard } from "@/components/page/Surface";
import { FlowColumns } from "@/components/page/FlowLayout";
import { ErrorNote } from "@/components/feedback/ErrorNote";
import { ApiError } from "@/lib/api/client";
import { cn } from "@/lib/cn";
import { count, naira } from "@/lib/format";
import { useLeaveGuard } from "@/lib/nav/useLeaveGuard";
import { useStoreProducts, useUpdateStore, type Store, type StoreProduct } from "@/lib/store/api";
import {
  choiceOf,
  tierRanges,
  useBulkVisibility,
  useSaveProductChannels,
  useSaveStoreChannels,
  useStoreChannels,
  type ChannelChoice,
  type ProductChannelSettings,
  type StoreChannels,
  type VolumeTier,
} from "@/lib/store/channels";
import { Loading, StoreTabs, WithStore, storefrontPath } from "./shared";

// Store channels, Figma 26 Nov 2026 ("Online Store" page): store channel
// setup, retail and wholesale storefront settings, product channel
// visibility and channel-specific product details. Prices are in naira
// (the designs' "$" is placeholder text).

// ── Shared pieces ─────────────────────────────────────────────────────────

/** Title, lead and the "CHANNELS" chip, then the store tabs. */
export function ChannelHeader({ title, lead }: { title: string; lead: string }) {
  return (
    <>
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div className="flex min-w-0 flex-col gap-2">
          <h1 className="text-title-lg text-ink-strong lg:text-[26px] lg:leading-[39px]">{title}</h1>
          <p className="max-w-3xl text-body-sm text-ink-muted">{lead}</p>
        </div>
        <span className="w-fit shrink-0 rounded-full bg-surface-tint-blue px-3 py-1 text-[10px] font-medium uppercase tracking-[0.02em] text-ink-brand md:min-w-[140px]">Channels</span>
      </div>
      <StoreTabs />
    </>
  );
}

export function Card({ title, subtitle, children, className }: { title: ReactNode; subtitle?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("flex min-w-0 flex-col rounded-lg border border-line-card bg-surface-card p-5 lg:p-6", className)}>
      <h2 className="text-[19px] font-semibold leading-7 text-ink-strong">{title}</h2>
      {subtitle && <p className="mt-1 text-caption text-ink-muted">{subtitle}</p>}
      <div className="mt-5 flex flex-col gap-5">{children}</div>
    </section>
  );
}

/** A side card row with a coloured bar ("Retail channel", "Shared catalogue"…). */
export function BarRow({ title, body, tone }: { title: ReactNode; body: ReactNode; tone: "blue" | "violet" | "green" }) {
  const bar = tone === "blue" ? "bg-accent-blue" : tone === "violet" ? "bg-accent-lavender" : "bg-accent-green";
  return (
    <div className="flex gap-3 rounded-md border border-line-card bg-surface-card px-4 py-3">
      <span aria-hidden="true" className={cn("w-[3px] shrink-0 rounded-full", bar)} />
      <span className="flex min-w-0 flex-col gap-1">
        <span className="text-body-sm font-semibold text-ink-strong">{title}</span>
        <span className="text-caption text-ink-muted">{body}</span>
      </span>
    </div>
  );
}

export function Pill({ tone, children }: { tone: "green" | "blue" | "violet" | "gold" | "grey"; children: ReactNode }) {
  const t = { green: "bg-success-bg text-success-ink", blue: "bg-surface-tint-blue text-ink-brand", violet: "bg-surface-tint-violet text-accent-lavender", gold: "bg-surface-tint-gold text-accent-gold", grey: "bg-surface-pale text-ink-muted" }[tone];
  return <span className={cn("inline-flex w-fit items-center rounded-full px-3 py-1 text-[10px] font-medium uppercase tracking-[0.02em]", t)}>{children}</span>;
}

/** An on/off switch with its label (role="switch"). */
function SwitchRow({ label, hint, checked, onChange, disabled }: { label: string; hint?: ReactNode; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="flex min-w-0 flex-col">
        <span className="text-body-sm font-medium text-ink-strong">{label}</span>
        {hint && <span className="text-caption text-ink-muted">{hint}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn("relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors focus-visible:shadow-focus disabled:opacity-50", checked ? "bg-brand-navy" : "bg-line-default")}
      >
        <span className={cn("inline-block size-5 rounded-full bg-surface-card transition-transform", checked ? "translate-x-6" : "translate-x-1")} />
      </button>
    </div>
  );
}

const digits = (v: string) => Number(String(v).replace(/[₦,\s]/g, ""));
const optional = (v: string) => (v.trim() ? digits(v) : null);

/** Server field messages ("wholesale.tiers.0.unitPrice" → message). */
export function fieldMap(err: unknown): Record<string, string> {
  if (!(err instanceof ApiError)) return {};
  const data = err.data as { errors?: Array<{ field: string; message: string }>; field?: string; message?: string };
  const out: Record<string, string> = {};
  for (const e of data.errors ?? []) if (e.field && !out[e.field]) out[e.field] = e.message;
  if (data.field && data.message && !out[data.field]) out[data.field] = data.message;
  return out;
}

interface TierRow {
  minQty: string;
  unitPrice: string;
}
const tierRows = (t: VolumeTier[]): TierRow[] => t.map((x) => ({ minQty: String(x.minQty), unitPrice: String(x.unitPrice) }));
const tiersOut = (rows: TierRow[]): VolumeTier[] => rows.filter((r) => r.minQty.trim() || r.unitPrice.trim()).map((r) => ({ minQty: digits(r.minQty), unitPrice: digits(r.unitPrice) }));

/** "Volume pricing tiers": order quantity and unit price per row. */
function TierEditor({ rows, onChange, errors, prefix }: { rows: TierRow[]; onChange: (r: TierRow[]) => void; errors: Record<string, string>; prefix: string }) {
  const set = (i: number, patch: Partial<TierRow>) => onChange(rows.map((r, n) => (n === i ? { ...r, ...patch } : r)));
  return (
    <div className="flex flex-col gap-3 rounded-lg bg-surface-pale p-3 lg:p-[14px]">
      <div className="hidden grid-cols-[minmax(0,1fr)_minmax(0,1fr)_44px] gap-3 px-1 text-[10px] font-medium uppercase tracking-[0.02em] text-ink-muted md:grid">
        <span>From quantity</span>
        <span>Unit price (₦)</span>
        <span className="sr-only">Remove</span>
      </div>
      {rows.length === 0 && <p className="px-1 text-caption text-ink-muted">No volume tiers yet. Buyers pay the base wholesale price at every quantity.</p>}
      {rows.map((r, i) => (
        <div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_44px] items-start gap-3 rounded-md bg-surface-card p-2">
          <Field label={`Tier ${i + 1}: from quantity`} hideLabel error={errors[`${prefix}.${i}.minQty`]}>
            <TextInput inputMode="numeric" placeholder="100" value={r.minQty} onChange={(e) => set(i, { minQty: e.target.value })} />
          </Field>
          <Field label={`Tier ${i + 1}: unit price`} hideLabel error={errors[`${prefix}.${i}.unitPrice`]}>
            <TextInput inputMode="decimal" placeholder="29,000" value={r.unitPrice} onChange={(e) => set(i, { unitPrice: e.target.value })} />
          </Field>
          <button type="button" onClick={() => onChange(rows.filter((_, n) => n !== i))} aria-label={`Remove tier ${i + 1}`} className="flex size-11 items-center justify-center rounded-md text-ink-muted hover:bg-surface-pale hover:text-danger">
            <IconTrash aria-hidden="true" className="size-5" />
          </button>
        </div>
      ))}
      {errors[prefix] && <p role="alert" className="text-caption text-danger">{errors[prefix]}</p>}
      {rows.length < 10 && (
        <Button type="button" variant="tonal" size="md" className="self-start" onClick={() => onChange([...rows, { minQty: "", unitPrice: "" }])}>
          <IconPlus aria-hidden="true" className="size-4" /> Add tier
        </Button>
      )}
    </div>
  );
}

/** The volume tiers as read-only rows ("100–249 units · ₦29,000"). */
function TierList({ tiers }: { tiers: VolumeTier[] }) {
  if (!tiers.length) return <p className="text-caption text-ink-muted">One price at every quantity.</p>;
  return (
    <ul className="flex flex-col gap-2">
      {tierRanges(tiers).map((t) => (
        <li key={t.minQty} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-md border border-line-card bg-surface-card px-3 py-2 text-caption">
          <span className="whitespace-nowrap text-ink-strong">{t.label}</span>
          <span className="font-semibold text-ink-brand">{naira(t.unitPrice)}</span>
        </li>
      ))}
    </ul>
  );
}

function WithChannels({ children }: { children: (c: StoreChannels, business: { retail: boolean; wholesale: boolean }, store: Store) => ReactNode }) {
  const q = useStoreChannels();
  return (
    <WithStore>
      {(store) =>
        q.isLoading ? (
          <Loading />
        ) : !q.data ? (
          <ErrorNote error={q.error ?? true} fallback="We couldn't load your store channels." onRetry={() => void q.refetch()} />
        ) : (
          children(q.data.channels, q.data.businessChannels, store)
        )
      }
    </WithStore>
  );
}

/** 409 business_channel_off: point to Settings → Selling channels. */
function BusinessChannelNote({ error }: { error: unknown }) {
  if (!(error instanceof ApiError && (error.data as { code?: string }).code === "business_channel_off")) return null;
  return (
    <div role="alert" className="flex flex-col gap-3 rounded-md bg-surface-tint-gold px-4 py-3 md:flex-row md:items-center md:justify-between">
      <p className="text-body-sm text-ink-strong">{error.message}</p>
      <ButtonLink to="/settings/channels" size="md" variant="secondary">
        Open selling channels
      </ButtonLink>
    </div>
  );
}
const isChannelOff = (e: unknown) => e instanceof ApiError && (e.data as { code?: string }).code === "business_channel_off";

// ── Store channel setup ───────────────────────────────────────────────────

const CHOICES: Array<{ key: ChannelChoice; title: string; body: string; tag: string }> = [
  { key: "retail", title: "Retail storefront", body: "Sell directly to individual customers with public product pages and standard checkout.", tag: "Public shopping" },
  { key: "wholesale", title: "Wholesale portal", body: "Serve approved business buyers with minimum quantities and volume pricing.", tag: "Business buyers" },
  { key: "both", title: "Retail + wholesale", body: "Run both experiences from one product catalogue with channel-specific rules.", tag: "Recommended" },
];

export function StoreChannelSetupPage() {
  return <WithChannels>{(c, biz) => <ChannelSetup channels={c} business={biz} />}</WithChannels>;
}

function ChannelSetup({ channels, business }: { channels: StoreChannels; business: { retail: boolean; wholesale: boolean } }) {
  const navigate = useNavigate();
  const save = useSaveStoreChannels();
  const [choice, setChoice] = useState<ChannelChoice>(choiceOf(channels));
  const [error, setError] = useState<unknown>(null);
  const changed = choice !== choiceOf(channels);
  const guard = useLeaveGuard(changed && !save.isSuccess);

  const onSave = async () => {
    setError(null);
    try {
      await save.mutateAsync({ retail: { enabled: choice !== "wholesale" }, wholesale: { enabled: choice !== "retail" } });
      guard.allow();
      navigate(choice === "retail" ? "/store/channels/retail" : "/store/channels/wholesale");
    } catch (err) {
      setError(err);
    }
  };
  const needsBusiness = (choice !== "retail" && !business.wholesale) || (choice !== "wholesale" && !business.retail);

  return (
    <div className="flex flex-col gap-6">
      {guard.dialog}
      <ChannelHeader title="Store channel setup" lead="Choose retail, wholesale or both while keeping one connected catalogue." />
      <FlowColumns
        main={
          <Card title="Choose how customers can shop" subtitle="Use one catalogue and configure a separate buying experience for each channel.">
            <fieldset className="flex flex-col gap-3">
              <legend className="sr-only">Store channels</legend>
              {CHOICES.map((o) => (
                <ChoiceCard key={o.key} name="store-channels" value={o.key} checked={choice === o.key} onChange={(v) => setChoice(v as ChannelChoice)} title={o.title} body={o.body} tag={o.tag} />
              ))}
            </fieldset>
            {needsBusiness && !isChannelOff(error) && (
              <p className="rounded-md bg-surface-tint-gold px-4 py-3 text-body-sm text-ink-strong">
                {choice === "retail" ? "Retail" : choice === "wholesale" ? "Wholesale" : !business.wholesale ? "Wholesale" : "Retail"} isn't switched on for your business yet. Turn it on in{" "}
                <Link to="/settings/channels" className="font-semibold text-ink-brand underline">
                  Settings → Selling channels
                </Link>{" "}
                first.
              </p>
            )}
            <p className="text-caption text-ink-muted">You can change channel settings later without duplicating products or customer records.</p>
            <BusinessChannelNote error={error} />
            {!isChannelOff(error) && <ErrorNote error={error} fallback="We couldn't save your store channels. Please try again." />}
            <div className="flex flex-col-reverse gap-3 md:flex-row md:justify-end">
              <ButtonLink to="/store" variant="secondary" className="md:min-w-[110px]">
                Back
              </ButtonLink>
              <Button onClick={() => void onSave()} loading={save.isPending} loadingText="Saving…" className="md:min-w-[176px]">
                Save &amp; continue
              </Button>
            </div>
          </Card>
        }
        side={
          <Card title="One account. Two experiences." subtitle="Keep your operations connected while each buyer sees the right storefront.">
            <div className="flex flex-col gap-3">
              <BarRow tone="blue" title="Retail channel" body="Public storefront, individual prices and guest checkout." />
              <BarRow tone="violet" title="Wholesale channel" body="Approved buyers, minimum order quantities and tiered pricing." />
              <BarRow tone="green" title="Shared catalogue" body="Manage product records and stock in one place." />
            </div>
            <div className="rounded-lg bg-surface-tint-blue px-4 py-4">
              <p className="text-body-sm font-semibold text-ink-brand">What stays connected</p>
              <ul className="mt-3 flex flex-col gap-1 text-caption text-ink-strong">
                <li>Product records and inventory</li>
                <li>Orders, customers and reports</li>
                <li>Store settings and publishing controls</li>
              </ul>
            </div>
            {!changed && (
              <div className="flex flex-col gap-2">
                {channels.retail.enabled && (
                  <Link to="/store/channels/retail" className="text-action font-semibold text-ink-brand hover:underline">
                    Retail storefront settings
                  </Link>
                )}
                {channels.wholesale.enabled && (
                  <Link to="/store/channels/wholesale" className="text-action font-semibold text-ink-brand hover:underline">
                    Wholesale storefront settings
                  </Link>
                )}
                <Link to="/store/products/channels" className="text-action font-semibold text-ink-brand hover:underline">
                  Product channel visibility
                </Link>
              </div>
            )}
            <Pill tone={changed ? "gold" : "green"}>{changed ? "Unsaved change" : choice === "both" ? "Both channels on" : `${choice === "retail" ? "Retail" : "Wholesale"} only`}</Pill>
          </Card>
        }
      />
    </div>
  );
}

// ── Retail storefront settings ────────────────────────────────────────────

export function RetailStorefrontSettingsPage() {
  return <WithChannels>{(c, _b, store) => <RetailSettings channels={c} store={store} />}</WithChannels>;
}

function RetailSettings({ channels, store }: { channels: StoreChannels; store: Store }) {
  const saveStore = useUpdateStore();
  const saveChannels = useSaveStoreChannels();
  const products = useStoreProducts();
  const [name, setName] = useState(store.storeName);
  const [email, setEmail] = useState(store.contactEmail ?? "");
  const [fee, setFee] = useState(store.deliveryFee ? String(store.deliveryFee) : "");
  const [enabled, setEnabled] = useState(channels.retail.enabled);
  const [error, setError] = useState<unknown>(null);
  const [saved, setSaved] = useState(false);
  const dirty = name !== store.storeName || email !== (store.contactEmail ?? "") || fee !== (store.deliveryFee ? String(store.deliveryFee) : "") || enabled !== channels.retail.enabled;
  const guard = useLeaveGuard(dirty);
  const errors = fieldMap(error);
  const url = `${window.location.origin}${storefrontPath(store)}`;
  const preview = (products.data ?? []).filter((p) => p.channels?.retail.visible !== false && p.isAvailable).slice(0, 3);

  const discard = () => {
    setName(store.storeName);
    setEmail(store.contactEmail ?? "");
    setFee(store.deliveryFee ? String(store.deliveryFee) : "");
    setEnabled(channels.retail.enabled);
    setError(null);
  };
  const onSave = async () => {
    setError(null);
    setSaved(false);
    if (!name.trim()) return setError(new ApiError("Enter your store name.", 400, { field: "storeName", message: "Enter your store name." }));
    if (fee.trim() && !(digits(fee) >= 0)) return setError(new ApiError("Enter the delivery fee as an amount, or leave it empty for free delivery.", 400, { field: "deliveryFee", message: "Enter the delivery fee as an amount, or leave it empty for free delivery." }));
    try {
      if (enabled !== channels.retail.enabled) await saveChannels.mutateAsync({ retail: { enabled } });
      await saveStore.mutateAsync({ storeName: name.trim(), contactEmail: email.trim(), deliveryFee: fee.trim() ? digits(fee) : 0 });
      guard.allow();
      setSaved(true);
    } catch (err) {
      setError(err);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {guard.dialog}
      <ChannelHeader title="Retail storefront settings" lead="Configure the public storefront, customer access and retail checkout preferences." />
      <FlowColumns
        main={
          <Card title="Retail storefront profile" subtitle="These details appear on your public customer-facing store.">
            <SwitchRow label="Retail storefront on" hint="Individual customers can shop at your store link." checked={enabled} onChange={setEnabled} />
            <div className="grid grid-cols-[minmax(0,1fr)] gap-4 border-t border-line-subtle pt-5 md:grid-cols-2 md:gap-x-8">
              <Field label="Store name" error={errors.storeName}>
                <TextInput value={name} onChange={(e) => setName(e.target.value)} autoComplete="organization" />
              </Field>
              <Field label="Store URL" hint="Add your own domain on the Domain tab (Premium).">
                <TextInput readOnly value={url.replace(/^https?:\/\//, "")} />
              </Field>
              <Field label="Support email" error={errors.contactEmail}>
                <TextInput type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
              </Field>
              <Field label="Delivery fee (₦)" hint="One flat fee per order. Leave empty for free delivery." error={errors.deliveryFee}>
                <TextInput inputMode="decimal" placeholder="2,500" value={fee} onChange={(e) => setFee(e.target.value)} />
              </Field>
            </div>
            <div className="flex flex-col gap-3 border-t border-line-subtle pt-5">
              <h3 className="text-body-lg font-semibold text-ink-strong">Customer access</h3>
              <p className="text-body-sm text-ink-secondary">Guest checkout is always on: customers buy with their email and phone, no account or password needed. They track orders with their order number.</p>
            </div>
            <div className="flex flex-col gap-3 border-t border-line-subtle pt-5">
              <h3 className="text-body-lg font-semibold text-ink-strong">Checkout and fulfilment</h3>
              <p className="text-body-sm text-ink-secondary">Customers pay by card, bank transfer or USSD through Paystack. The delivery fee above is added to each order; no tax is added.</p>
            </div>
            <BusinessChannelNote error={error} />
            {!isChannelOff(error) && !Object.keys(errors).length && <ErrorNote error={error} fallback="We couldn't save your retail settings. Please try again." />}
            {saved && !dirty && (
              <p role="status" className="text-body-sm text-success-ink">
                Retail settings saved.
              </p>
            )}
            <div className="flex flex-col-reverse gap-3 md:flex-row md:justify-end">
              <Button variant="secondary" onClick={discard} disabled={!dirty} className="md:min-w-[110px]">
                Discard
              </Button>
              <Button onClick={() => void onSave()} loading={saveStore.isPending || saveChannels.isPending} loadingText="Saving…" className="md:min-w-[176px]">
                Save retail settings
              </Button>
            </div>
          </Card>
        }
        side={
          <Card title="Retail storefront preview">
            <Pill tone={enabled ? "green" : "grey"}>{enabled ? "Public retail" : "Retail off"}</Pill>
            <div aria-hidden="true" className="flex flex-col gap-4 overflow-hidden rounded-lg border border-line-card bg-surface-card">
              <p className="truncate bg-surface-pale px-3 py-2 text-[10px] text-ink-muted">{url.replace(/^https?:\/\//, "")}</p>
              <div className="flex flex-col gap-1 px-4">
                <p className="text-body-sm font-semibold uppercase text-ink-brand">{name || store.storeName}</p>
                <p className="line-clamp-2 text-caption text-ink-muted">{store.description}</p>
              </div>
              <div className="mx-4 rounded-md bg-surface-tint-blue px-4 py-5">
                <p className="text-body-sm font-semibold text-ink-strong">New season, new favourites</p>
                <p className="mt-1 text-[10px] text-ink-muted">Discover the latest collection.</p>
              </div>
              <div className="grid grid-cols-3 gap-2 px-4 pb-4">
                {(preview.length ? preview : [null, null, null]).map((p, i) => (
                  <div key={p?._id ?? i} className="flex min-w-0 flex-col gap-1">
                    <div className={cn("aspect-[4/5] overflow-hidden rounded-md", ["bg-surface-tint-violet", "bg-success-bg", "bg-surface-tint-gold"][i])}>{p?.images[0] && <img src={p.images[0]} alt="" className="size-full object-cover" />}</div>
                    {p && <span className="truncate text-[10px] text-ink-muted">{p.name}</span>}
                  </div>
                ))}
              </div>
            </div>
            <BarRow tone="green" title="Guest checkout enabled" body="Customers can place an order without creating an account." />
            <Pill tone={dirty ? "gold" : "green"}>{dirty ? "Ready to save" : "Saved"}</Pill>
          </Card>
        }
      />
    </div>
  );
}

// ── Wholesale storefront settings ─────────────────────────────────────────

export function WholesaleStorefrontSettingsPage() {
  return <WithChannels>{(c, b) => <WholesaleSettings channels={c} business={b} />}</WithChannels>;
}

function WholesaleSettings({ channels, business }: { channels: StoreChannels; business: { wholesale: boolean } }) {
  const save = useSaveStoreChannels();
  const w = channels.wholesale;
  const initial = useMemo(
    () => ({ enabled: w.enabled, access: w.access, moq: w.moq ? String(w.moq) : "", casePack: w.casePack ? String(w.casePack) : "", minOrderValue: w.minOrderValue ? String(w.minOrderValue) : "", tiers: tierRows(w.tiers), buyerMessage: w.buyerMessage }),
    [w]
  );
  const [form, setForm] = useState(initial);
  useEffect(() => setForm(initial), [initial]);
  const [error, setError] = useState<unknown>(null);
  const [saved, setSaved] = useState(false);
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const guard = useLeaveGuard(dirty);
  const errors = fieldMap(error);
  const set = (patch: Partial<typeof form>) => {
    setSaved(false);
    setForm((f) => ({ ...f, ...patch }));
  };

  const onSave = async () => {
    setError(null);
    try {
      await save.mutateAsync({
        wholesale: { enabled: form.enabled, access: form.access, moq: optional(form.moq), casePack: optional(form.casePack), minOrderValue: optional(form.minOrderValue), tiers: tiersOut(form.tiers), buyerMessage: form.buyerMessage },
      });
      guard.allow();
      setSaved(true);
    } catch (err) {
      setError(err);
    }
  };
  const moq = optional(form.moq);

  return (
    <div className="flex flex-col gap-6">
      {guard.dialog}
      <ChannelHeader title="Wholesale storefront settings" lead="Configure buyer access, minimum order quantities, case packs and volume pricing." />
      {!business.wholesale && (
        <div className="flex flex-col gap-3 rounded-md bg-surface-tint-gold px-4 py-3 md:flex-row md:items-center md:justify-between">
          <p className="text-body-sm text-ink-strong">Wholesale isn't switched on for your business yet. Turn it on first, then set your wholesale rules here.</p>
          <ButtonLink to="/settings/channels" size="md" variant="secondary">
            Open selling channels
          </ButtonLink>
        </div>
      )}
      <FlowColumns
        main={
          <Card title="Wholesale buyer access" subtitle="Set the rules business buyers must meet before placing bulk orders.">
            <SwitchRow label="Enable wholesale channel" checked={form.enabled} onChange={(v) => set({ enabled: v })} />
            <fieldset className="flex flex-col gap-3 border-t border-line-subtle pt-5">
              <legend className="mb-3 text-body-sm font-semibold text-ink-strong">Who can place wholesale orders?</legend>
              <div className="grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2">
                <ChoiceCard name="wholesale-access" value="approval" checked={form.access === "approval"} onChange={() => set({ access: "approval" })} title="Approval required" body="Review business accounts before they can see wholesale prices." tag="Recommended" />
                <ChoiceCard name="wholesale-access" value="invite" checked={form.access === "invite"} onChange={() => set({ access: "invite" })} title="Invite-only" body="Only invited buyers can access the portal." tag="Private" />
              </div>
            </fieldset>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-3">
              <Field label="Minimum order quantity" hint="Units per product" error={errors["wholesale.moq"]}>
                <TextInput inputMode="numeric" placeholder="24" value={form.moq} onChange={(e) => set({ moq: e.target.value })} />
              </Field>
              <Field label="Case pack" hint="Sold in multiples of" error={errors["wholesale.casePack"]}>
                <TextInput inputMode="numeric" placeholder="6" value={form.casePack} onChange={(e) => set({ casePack: e.target.value })} />
              </Field>
              <Field label="Minimum order value (₦)" hint="Per order, before delivery" error={errors["wholesale.minOrderValue"]}>
                <TextInput inputMode="decimal" placeholder="250,000" value={form.minOrderValue} onChange={(e) => set({ minOrderValue: e.target.value })} />
              </Field>
            </div>
            <div className="flex flex-col gap-3">
              <h3 className="text-body-lg font-semibold text-ink-strong">Volume pricing tiers</h3>
              <p className="-mt-2 text-caption text-ink-muted">Store-wide defaults. A product's own tiers (Products → Channels) take priority.</p>
              <TierEditor rows={form.tiers} onChange={(tiers) => set({ tiers })} errors={errors} prefix="wholesale.tiers" />
            </div>
            <Field label="Buyer-facing message" hint="Shown on your wholesale portal's sign-in page." error={errors["wholesale.buyerMessage"]}>
              <TextArea rows={3} maxLength={300} value={form.buyerMessage} onChange={(e) => set({ buyerMessage: e.target.value })} />
            </Field>
            <BusinessChannelNote error={error} />
            {!isChannelOff(error) && !Object.keys(errors).some((k) => k.startsWith("wholesale.")) && <ErrorNote error={error} fallback="We couldn't save your wholesale settings. Please try again." />}
            {saved && !dirty && (
              <p role="status" className="text-body-sm text-success-ink">
                Wholesale settings saved.
              </p>
            )}
            <div className="flex flex-col-reverse gap-3 md:flex-row md:justify-end">
              <ButtonLink to="/store/wholesale/buyers" variant="secondary">
                Buyers and publishing
              </ButtonLink>
              <Button onClick={() => void onSave()} loading={save.isPending} loadingText="Saving…" className="md:min-w-[204px]">
                Save settings
              </Button>
            </div>
          </Card>
        }
        side={
          <Card title="Wholesale rules at a glance">
            <Pill tone={form.enabled ? "green" : "grey"}>{form.enabled ? "Wholesale enabled" : "Wholesale off"}</Pill>
            <div className="flex flex-col gap-3">
              <BarRow tone="violet" title={form.access === "approval" ? "Buyer approval" : "Invite-only"} body={form.access === "approval" ? "Business accounts are reviewed before access." : "Only buyers you invite can sign in."} />
              <BarRow tone="blue" title={moq ? `${count(moq)}-unit minimum` : "No minimum quantity"} body={moq ? "The cart checks minimum quantities." : "Buyers can order any quantity."} />
              <BarRow tone="green" title="Volume discounts" body={form.tiers.length ? "Unit prices drop as quantities increase." : "Add tiers to reward bigger orders."} />
            </div>
            {tiersOut(form.tiers).every((t) => t.minQty > 0 && t.unitPrice > 0) && <TierList tiers={tiersOut(form.tiers)} />}
            <div className="rounded-lg bg-surface-tint-blue px-4 py-4">
              <p className="text-body-sm font-semibold text-ink-brand">Buyer-facing message</p>
              <p className="mt-2 text-caption text-ink-strong">{form.buyerMessage}</p>
            </div>
            <Pill tone="gold">{form.access === "approval" ? "Approval required" : "Invite-only"}</Pill>
          </Card>
        }
      />
    </div>
  );
}

// ── Product channel visibility ────────────────────────────────────────────

type Filter = "all" | "retail" | "wholesale";

export function ProductChannelVisibilityPage() {
  return <WithChannels>{(c) => <Visibility channels={c} />}</WithChannels>;
}

function Visibility({ channels }: { channels: StoreChannels }) {
  const products = useStoreProducts();
  const bulk = useBulkVisibility();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const all = products.data ?? [];
  const rows = all.filter((p) => {
    const q = search.trim().toLowerCase();
    if (q && !p.name.toLowerCase().includes(q) && !(p.sku ?? "").toLowerCase().includes(q)) return false;
    if (filter === "retail") return p.channels?.retail.visible;
    if (filter === "wholesale") return p.channels?.wholesale.visible;
    return true;
  });
  const toggle = (id: string) => setPicked((s) => (s.has(id) ? new Set([...s].filter((x) => x !== id)) : new Set([...s, id])));

  const apply = async (ids: string[], change: { retail?: boolean; wholesale?: boolean }) => {
    setError(null);
    setResult(null);
    try {
      const r = await bulk.mutateAsync({ ids, ...change });
      setResult(r.skipped.length ? `${r.message} ${r.skipped.map((s) => s.name).join(", ")}.` : r.message);
      setPicked(new Set());
    } catch (err) {
      setError(err);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <ChannelHeader title="Product channel visibility" lead="Manage retail and wholesale visibility independently from one product catalogue." />
      <Card title="Catalogue channel visibility" subtitle="Choose where each product can be sold.">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <label className="relative min-w-0 md:w-[310px]">
            <span className="sr-only">Search products or SKU</span>
            <IconSearch aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" />
            <TextInput className="pl-9 lg:pl-9" placeholder="Search products or SKU" value={search} onChange={(e) => setSearch(e.target.value)} />
          </label>
          <div role="group" aria-label="Show" className="flex flex-wrap gap-2">
            {(["all", "retail", "wholesale"] as const).map((f) => (
              <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)} className={cn("min-h-11 rounded-full px-4 text-caption font-semibold uppercase", filter === f ? (f === "wholesale" ? "bg-surface-tint-violet text-accent-lavender" : "bg-surface-tint-blue text-ink-brand") : "text-ink-muted hover:text-ink-brand")}>
                {f === "all" ? "All" : f}
              </button>
            ))}
          </div>
        </div>
        {picked.size > 0 && (
          <div className="flex flex-col gap-3 rounded-md bg-surface-tint-blue px-4 py-3 md:flex-row md:flex-wrap md:items-center">
            <p className="text-body-sm font-semibold text-ink-strong">Bulk edit {count(picked.size)} selected</p>
            <div className="flex flex-wrap gap-2">
              {channels.retail.enabled && (
                <>
                  <Button size="md" variant="secondary" onClick={() => void apply([...picked], { retail: true })} disabled={bulk.isPending}>Show in retail</Button>
                  <Button size="md" variant="secondary" onClick={() => void apply([...picked], { retail: false })} disabled={bulk.isPending}>Hide from retail</Button>
                </>
              )}
              {channels.wholesale.enabled && (
                <>
                  <Button size="md" variant="secondary" onClick={() => void apply([...picked], { wholesale: true })} disabled={bulk.isPending}>Show in wholesale</Button>
                  <Button size="md" variant="secondary" onClick={() => void apply([...picked], { wholesale: false })} disabled={bulk.isPending}>Hide from wholesale</Button>
                </>
              )}
            </div>
          </div>
        )}
        {result && <p role="status" className="text-body-sm text-success-ink">{result}</p>}
        <ErrorNote error={error} fallback="We couldn't update those products. Please try again." />
        {products.isLoading ? (
          <Loading />
        ) : products.error ? (
          <ErrorNote error={products.error} fallback="We couldn't load your products." onRetry={() => void products.refetch()} />
        ) : all.length === 0 ? (
          <div className="flex flex-col items-start gap-3 rounded-md bg-surface-pale px-4 py-6">
            <p className="text-body-sm text-ink-secondary">No store products yet. Add products or bring them in from Inventory, then choose their channels here.</p>
            <ButtonLink to="/store/products/new" size="md">Add a product</ButtonLink>
          </div>
        ) : (
          <>
            <div className="hidden grid-cols-[28px_minmax(0,2.4fr)_80px_minmax(0,2fr)_9rem] gap-4 border-b border-line-subtle px-4 pb-3 text-[10px] font-medium uppercase tracking-[0.02em] text-ink-muted md:grid">
              <span><span className="sr-only">Select</span></span>
              <span>Product</span>
              <span>Stock</span>
              <span>Visibility</span>
              <span><span className="sr-only">Details</span></span>
            </div>
            <ul className="flex flex-col gap-3">
              {rows.map((p) => (
                <VisibilityRow key={p._id} product={p} channels={channels} picked={picked.has(p._id)} onPick={() => toggle(p._id)} onChange={(c) => void apply([p._id], c)} busy={bulk.isPending} />
              ))}
            </ul>
            {rows.length === 0 && <p className="text-body-sm text-ink-muted">No products match. Try another search or filter.</p>}
            <p className="text-caption text-ink-muted">
              Showing {count(rows.length)} of {count(all.length)} products · Changes save to the shared catalogue.
            </p>
          </>
        )}
      </Card>
    </div>
  );
}

function ChannelPill({ on, label, onClick, disabled, tone }: { on: boolean; label: string; onClick: () => void; disabled?: boolean; tone: "green" | "blue" }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      disabled={disabled}
      className={cn("min-h-11 rounded-full px-4 text-caption font-medium transition-colors disabled:opacity-50 md:min-h-9", on ? (tone === "green" ? "bg-success-bg text-success-ink" : "bg-surface-tint-blue text-ink-brand") : "bg-surface-pale text-ink-muted")}
    >
      {label} {on ? "on" : "off"}
    </button>
  );
}

function VisibilityRow({ product: p, channels, picked, onPick, onChange, busy }: { product: StoreProduct; channels: StoreChannels; picked: boolean; onPick: () => void; onChange: (c: { retail?: boolean; wholesale?: boolean }) => void; busy: boolean }) {
  const c = p.channels;
  const retail = Boolean(c?.retail.visible);
  const wholesale = Boolean(c?.wholesale.visible);
  return (
    <li className="grid grid-cols-[28px_minmax(0,1fr)] items-center gap-x-4 gap-y-3 rounded-lg border border-line-card px-4 py-3 md:grid-cols-[28px_minmax(0,2.4fr)_80px_minmax(0,2fr)_9rem]">
      <label className="-m-3 flex size-11 cursor-pointer items-center justify-center">
        <input type="checkbox" checked={picked} onChange={onPick} aria-label={`Select ${p.name}`} className="size-5 accent-brand-navy" />
      </label>
      <div className="flex min-w-0 items-center gap-3">
        <span className="size-12 shrink-0 overflow-hidden rounded-md bg-surface-tint-blue">{p.images[0] && <img src={p.images[0]} alt="" className="size-full object-cover" />}</span>
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-body-sm font-semibold text-ink-strong">{p.name}</span>
          <span className="truncate text-caption text-ink-muted">{p.sku || "No SKU"}</span>
        </span>
      </div>
      <span className="col-start-2 text-body-sm text-ink-strong md:col-start-auto">
        <span className="md:sr-only">Stock: </span>
        {count(p.stockQuantity)}
      </span>
      <div className="col-start-2 flex flex-wrap gap-2 md:col-start-auto">
        <ChannelPill tone="green" label="Retail" on={retail} disabled={busy || (!retail && !channels.retail.enabled)} onClick={() => onChange({ retail: !retail })} />
        <ChannelPill tone="blue" label="Wholesale" on={wholesale} disabled={busy || (!wholesale && !channels.wholesale.enabled)} onClick={() => onChange({ wholesale: !wholesale })} />
      </div>
      <Link to={`/store/products/${p._id}/channels`} className="col-start-2 text-action font-semibold text-ink-brand hover:underline md:col-start-auto md:justify-self-end">
        Channel details
      </Link>
    </li>
  );
}

// ── Channel-specific product details ──────────────────────────────────────

export function ProductChannelDetailsPage() {
  const { id = "" } = useParams();
  const products = useStoreProducts();
  return (
    <WithChannels>
      {(c) => {
        if (products.isLoading) return <Loading />;
        const p = products.data?.find((x) => x._id === id);
        if (!p) return <ErrorNote error={products.error ?? true} fallback="We couldn't find this product. It may have been deleted." onRetry={() => void products.refetch()} />;
        return <ProductChannels key={p._id} product={p} channels={c} />;
      }}
    </WithChannels>
  );
}

function ProductChannels({ product: p, channels }: { product: StoreProduct; channels: StoreChannels }) {
  const navigate = useNavigate();
  const save = useSaveProductChannels(p._id);
  const current: ProductChannelSettings = p.channels ?? { retail: { visible: true }, wholesale: { visible: false, unitPrice: null, moq: null, casePack: null, tiers: [], description: null } };
  const initial = useMemo(
    () => ({
      retailVisible: current.retail.visible,
      wholesaleVisible: current.wholesale.visible,
      unitPrice: current.wholesale.unitPrice ? String(current.wholesale.unitPrice) : "",
      moq: current.wholesale.moq ? String(current.wholesale.moq) : "",
      casePack: current.wholesale.casePack ? String(current.wholesale.casePack) : "",
      tiers: tierRows(current.wholesale.tiers),
      description: current.wholesale.description ?? "",
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [p.channels]
  );
  const [form, setForm] = useState(initial);
  const [tab, setTab] = useState<"retail" | "wholesale">(channels.wholesale.enabled ? "wholesale" : "retail");
  const [error, setError] = useState<unknown>(null);
  const [saved, setSaved] = useState(false);
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const guard = useLeaveGuard(dirty && !saved);
  const errors = fieldMap(error);
  const set = (patch: Partial<typeof form>) => {
    setSaved(false);
    setForm((f) => ({ ...f, ...patch }));
  };

  const onSave = async () => {
    setError(null);
    try {
      await save.mutateAsync({
        retail: { visible: form.retailVisible },
        wholesale: { visible: form.wholesaleVisible, unitPrice: optional(form.unitPrice), moq: optional(form.moq), casePack: optional(form.casePack), tiers: tiersOut(form.tiers), description: form.description },
      });
      guard.allow();
      setSaved(true);
    } catch (err) {
      setError(err);
      // Show the tab that has the problem.
      const f = Object.keys(fieldMap(err))[0] ?? "";
      if (f.startsWith("retail")) setTab("retail");
      else if (f.startsWith("wholesale")) setTab("wholesale");
    }
  };

  const tiers = tiersOut(form.tiers).filter((t) => t.minQty > 0 && t.unitPrice > 0);
  const fromPrice = optional(form.unitPrice) ?? tiers[0]?.unitPrice ?? null;
  const fromQty = tiers[0]?.minQty ?? optional(form.moq);
  const tabClass = (on: boolean) => cn("flex min-h-11 flex-1 items-center justify-center rounded-md px-3 text-caption font-medium", on ? "bg-brand-navy text-ink-on-brand" : "text-ink-secondary hover:text-ink-brand");

  return (
    <div className="flex flex-col gap-6">
      {guard.dialog}
      <ChannelHeader title="Channel-specific product details" lead="Set channel-specific prices, minimums and descriptions on a single product record." />
      <FlowColumns
        main={
          <section className="flex min-w-0 flex-col gap-5 rounded-lg border border-line-card bg-surface-card p-5 lg:p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 flex-col gap-1">
                <h2 className="truncate text-[19px] font-semibold leading-7 text-ink-strong">{p.name}</h2>
                <p className="text-caption text-ink-muted">
                  {[p.sku, p.stockQuantity > 0 ? `${count(p.stockQuantity)} in stock` : "Out of stock"].filter(Boolean).join(" · ")}
                </p>
              </div>
              <Status tone={p.isAvailable ? "success" : "neutral"}>{p.isAvailable ? "Active" : "Hidden"}</Status>
            </div>
            <div role="tablist" aria-label="Channel" className="flex gap-1 rounded-md bg-surface-pale p-1">
              <button type="button" role="tab" aria-selected={tab === "retail"} onClick={() => setTab("retail")} className={tabClass(tab === "retail")}>
                Retail details
              </button>
              <button type="button" role="tab" aria-selected={tab === "wholesale"} onClick={() => setTab("wholesale")} className={tabClass(tab === "wholesale")}>
                Wholesale details
              </button>
            </div>

            {tab === "retail" ? (
              <div role="tabpanel" aria-label="Retail details" className="flex flex-col gap-5">
                <SwitchRow label="Show in retail storefront" hint={channels.retail.enabled ? "Individual customers can buy this product." : "Turn on the retail storefront in Store channel setup first."} checked={form.retailVisible} onChange={(v) => set({ retailVisible: v })} disabled={!channels.retail.enabled && !form.retailVisible} />
                {errors["retail.visible"] && <p role="alert" className="text-caption text-danger">{errors["retail.visible"]}</p>}
                <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
                  <Field label="Retail price" hint="Change it on the product form.">
                    <TextInput readOnly value={naira(p.price)} />
                  </Field>
                </div>
                <Link to={`/store/products/${p._id}/edit`} className="text-action font-semibold text-ink-brand hover:underline">
                  Edit retail price, photos and description
                </Link>
              </div>
            ) : (
              <div role="tabpanel" aria-label="Wholesale details" className="flex flex-col gap-5">
                <SwitchRow label="Show in wholesale portal" hint={channels.wholesale.enabled ? "Approved business buyers can order this product." : "Turn on the wholesale channel in Store channel setup first."} checked={form.wholesaleVisible} onChange={(v) => set({ wholesaleVisible: v })} disabled={!channels.wholesale.enabled && !form.wholesaleVisible} />
                {errors["wholesale.visible"] && <p role="alert" className="text-caption text-danger">{errors["wholesale.visible"]}</p>}
                <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-3">
                  <Field label="Wholesale unit price (₦)" error={errors["wholesale.unitPrice"]}>
                    <TextInput inputMode="decimal" placeholder="29,000" value={form.unitPrice} onChange={(e) => set({ unitPrice: e.target.value })} />
                  </Field>
                  <Field label="Retail reference price">
                    <TextInput readOnly value={naira(p.price)} />
                  </Field>
                  <Field label="Minimum order quantity" hint={channels.wholesale.moq ? `Store default: ${count(channels.wholesale.moq)}` : undefined} error={errors["wholesale.moq"]}>
                    <TextInput inputMode="numeric" placeholder={channels.wholesale.moq ? String(channels.wholesale.moq) : "24"} value={form.moq} onChange={(e) => set({ moq: e.target.value })} />
                  </Field>
                  <Field label="Case pack" hint={channels.wholesale.casePack ? `Store default: ${count(channels.wholesale.casePack)}` : undefined} error={errors["wholesale.casePack"]}>
                    <TextInput inputMode="numeric" placeholder={channels.wholesale.casePack ? String(channels.wholesale.casePack) : "6"} value={form.casePack} onChange={(e) => set({ casePack: e.target.value })} />
                  </Field>
                </div>
                <div className="flex flex-col gap-3">
                  <h3 className="text-body-lg font-semibold text-ink-strong">Wholesale volume pricing</h3>
                  <TierEditor rows={form.tiers} onChange={(t) => set({ tiers: t })} errors={errors} prefix="wholesale.tiers" />
                </div>
                <Field label="Wholesale description" hint="Shown to wholesale buyers instead of the retail description." error={errors["wholesale.description"]}>
                  <TextArea rows={3} maxLength={1000} placeholder="Available in case packs for approved retail partners." value={form.description} onChange={(e) => set({ description: e.target.value })} />
                </Field>
              </div>
            )}
            {!Object.keys(errors).length && <ErrorNote error={error} fallback="We couldn't save the channel details. Please try again." />}
            {saved && (
              <p role="status" className="text-body-sm text-success-ink">
                Product channel details saved.
              </p>
            )}
            <div className="flex flex-col-reverse gap-3 md:flex-row md:justify-end">
              <Button variant="secondary" onClick={() => navigate("/store/products/channels")} className="md:min-w-[110px]">
                Cancel
              </Button>
              <Button onClick={() => void onSave()} loading={save.isPending} loadingText="Saving…" className="md:min-w-[186px]">
                Save product details
              </Button>
            </div>
          </section>
        }
        side={
          <Card title="Wholesale buyer preview">
            <Pill tone="violet">Wholesale</Pill>
            <div className="flex flex-col gap-4 rounded-lg border border-line-card bg-surface-pale p-4">
              <div className="flex flex-wrap gap-4">
                <span className="aspect-square w-20 shrink-0 overflow-hidden rounded-md bg-surface-tint-blue">{p.images[0] && <img src={p.images[0]} alt="" className="size-full object-cover" />}</span>
                <div className="flex min-w-[140px] flex-1 flex-col gap-1">
                  <p className="truncate text-body-sm font-semibold text-ink-strong">{p.name}</p>
                  {p.sku && <p className="text-[10px] text-ink-muted">{p.sku}</p>}
                  <p className="mt-2 text-title-sm text-ink-brand">{fromPrice ? naira(fromPrice) : "Price not set"}</p>
                  {fromPrice && <p className="text-[10px] text-ink-muted">per unit{fromQty ? ` · from ${count(fromQty)} units` : ""}</p>}
                </div>
              </div>
              <div className="flex flex-col gap-2 border-t border-line-subtle pt-3 text-caption text-ink-strong">
                <p>Minimum order: {count(optional(form.moq) ?? channels.wholesale.moq ?? 1)} units</p>
                {(optional(form.casePack) ?? channels.wholesale.casePack) && <p>Case pack: {count(optional(form.casePack) ?? channels.wholesale.casePack ?? 1)} units</p>}
              </div>
              {tiers.length > 0 && <TierList tiers={tiers} />}
            </div>
            <BarRow tone="blue" title="Retail price remains separate" body={`Retail customers continue to see the ${naira(p.price)} price.`} />
            <BarRow tone="green" title="Shared stock level" body="Both channels reserve from the same inventory record." />
          </Card>
        }
      />
    </div>
  );
}
