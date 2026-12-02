import { createContext, useContext, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, Navigate, NavLink, Outlet, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { IconBuildingWarehouse, IconLock, IconMinus, IconPlus, IconShoppingCart, IconTrash } from "@tabler/icons-react";
import { Button, ButtonLink, EmptyState, Field, OtpInput, Spinner, TextArea, TextInput } from "@/components/ui";
import { ErrorNote } from "@/components/feedback/ErrorNote";
import { PayTermsNote } from "@/components/legal/PayTermsNote";
import { DetailRows } from "@/components/page/Blocks";
import { ChannelState } from "@/components/page/ChannelState";
import { ApiError } from "@/lib/api/client";
import { describeError } from "@/lib/api/errorMessage";
import { cn } from "@/lib/cn";
import { count, naira } from "@/lib/format";
import { usePageMeta } from "@/lib/seo/meta";
import { browser, categoryLabel, isPaymentsUnavailable, retryStorePayment, verifyStorePayment, type PublicOrder } from "@/lib/store/api";
import { tierRanges } from "@/lib/store/channels";
import {
  appliedStore,
  applyForWholesale,
  buyerSession,
  checkoutWholesale,
  errorCode,
  firstValidQty,
  payingStore,
  qtyProblem,
  requestWholesaleCode,
  stepFor,
  termsFor,
  useBuyerSignIn,
  useWholesaleCart,
  useWholesalePortal,
  useWholesaleProducts,
  useWholesaleQuote,
  verifyWholesaleCode,
  type CartLine,
  type PortalBuyer,
  type PortalInfo,
  type QuoteProblem,
  type WholesaleProduct,
  type WholesaleQuote,
} from "@/lib/store/wholesale";

// Wholesale portal for trade buyers (Figma 26 Nov "Channel-aware storefront",
// "Wholesale cart and checkout", "Empty and error states"). Same look as the
// retail storefront, its own shell: the portal works from its own API, and a
// buyer's sign-in is separate from any BiManage account.

interface Portal {
  slug: string;
  base: string;
  info: PortalInfo;
  /** The signed-in buyer (only approved buyers can sign in). */
  buyer: PortalBuyer | null;
  approved: boolean;
  /** A saved sign-in stopped working (expired, or the store changed their access). */
  signedOut: boolean;
  dismissSignedOut: () => void;
  signOut: () => Promise<void>;
  /** A request answered 401: the token is no longer valid. */
  lostSession: () => void;
}
const Ctx = createContext<Portal | null>(null);
const usePortal = () => {
  const v = useContext(Ctx);
  if (!v) throw new Error("usePortal outside WholesaleLayout");
  return v;
};

const Center = ({ children }: { children: ReactNode }) => <div className="flex min-h-dvh items-center justify-center bg-surface-page px-5">{children}</div>;
const Loading = ({ label = "Loading…" }: { label?: string }) => (
  <div className="flex justify-center py-16 text-ink-brand" role="status">
    <Spinner className="size-8" />
    <span className="sr-only">{label}</span>
  </div>
);

export function WholesaleLayout() {
  const { slug = "" } = useParams();
  const portal = useWholesalePortal(slug);
  const { signOut } = useBuyerSignIn(slug);
  const [signedOut, setSignedOut] = useState(false);
  const info = portal.data;

  // A saved token that no longer finds the buyer: forget it and say why.
  useEffect(() => {
    if (info && !info.buyer && buyerSession.get(slug)) {
      buyerSession.clear(slug);
      setSignedOut(true);
    }
  }, [info, slug]);

  if (portal.isLoading) {
    return (
      <Center>
        <span role="status" className="text-ink-brand">
          <Spinner className="size-8" />
          <span className="sr-only">Opening the wholesale portal…</span>
        </span>
      </Center>
    );
  }
  if (portal.error) {
    return (
      <Center>
        <ErrorNote error={portal.error} fallback="We couldn't open this wholesale portal. Please try again." onRetry={() => void portal.refetch()} />
      </Center>
    );
  }
  if (!info) {
    return (
      <Center>
        <div className="flex max-w-md flex-col items-center gap-3 text-center">
          <IconBuildingWarehouse aria-hidden="true" className="size-10 text-ink-brand" />
          <h1 className="text-title-md text-ink-strong">This wholesale portal isn't open</h1>
          <p className="text-body-lg text-ink-muted">The store may not sell wholesale online yet, or the link has changed. Check the link in your email, or contact the store.</p>
        </div>
      </Center>
    );
  }

  const buyer = info.buyer;
  const value: Portal = {
    slug,
    base: `/s/${slug}/wholesale`,
    info,
    buyer,
    approved: buyer?.status === "approved",
    signedOut,
    dismissSignedOut: () => setSignedOut(false),
    signOut: async () => {
      setSignedOut(false);
      await signOut();
    },
    lostSession: () => {
      buyerSession.clear(slug);
      setSignedOut(true);
      void portal.refetch();
    },
  };
  return (
    <Ctx.Provider value={value}>
      <PortalMeta info={info} />
      <Shell>
        <Outlet />
      </Shell>
    </Ctx.Provider>
  );
}

function PortalMeta({ info }: { info: PortalInfo }) {
  usePageMeta({ title: `${info.storeName} wholesale`, description: `Wholesale buying from ${info.storeName} for approved business buyers.` });
  return null;
}

function CartCount() {
  const { slug } = usePortal();
  const { units } = useWholesaleCart(slug);
  return <>{units > 0 ? ` (${count(units)})` : ""}</>;
}

function Shell({ children }: { children: ReactNode }) {
  const { info, base, buyer, approved, signOut, signedOut, dismissSignedOut } = usePortal();
  return (
    <div className="min-h-dvh bg-surface-page">
      <a href="#wholesale-main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-surface-card focus:px-4 focus:py-2">
        Skip to content
      </a>
      <header className="sticky top-0 z-20 border-b border-line-card bg-surface-card">
        <div className="mx-auto flex h-mobile-header max-w-6xl items-center justify-between gap-3 px-5 lg:h-header">
          <Link to={base} className="flex min-w-0 items-center gap-2 text-title-sm font-semibold uppercase tracking-wide text-ink-brand">
            <span className="truncate">{info.storeName}</span>
            <span className="hidden shrink-0 rounded-full bg-surface-tint-violet px-3 py-1 text-[10px] font-medium tracking-[0.02em] text-accent-lavender md:inline-flex">Wholesale portal</span>
          </Link>
          <nav aria-label="Wholesale portal" className="flex shrink-0 items-center gap-4 text-action font-semibold text-ink-strong lg:gap-6">
            <NavLink to={base} end className="hidden hover:underline md:inline">
              Products
            </NavLink>
            <NavLink to={`${base}/cart`} className="flex min-h-11 items-center gap-1 text-ink-brand hover:underline md:text-ink-strong">
              <IconShoppingCart aria-hidden="true" className="size-5 md:size-4" /> Order
              <CartCount />
            </NavLink>
            {buyer ? (
              <button type="button" onClick={() => void signOut()} className="min-h-11 hover:underline">
                Sign out
              </button>
            ) : (
              <NavLink to={`${base}/sign-in`} className="flex min-h-11 items-center hover:underline">
                Sign in
              </NavLink>
            )}
          </nav>
        </div>
      </header>
      <main id="wholesale-main" className="mx-auto w-full max-w-6xl px-5 pb-12 pt-5 lg:pt-6">
        {signedOut && (
          <div role="status" className="mb-5 flex flex-col gap-3 rounded-lg bg-surface-tint-gold px-4 py-3 md:flex-row md:items-center md:justify-between">
            <p className="text-body-sm text-ink-strong">You&apos;ve been signed out of the wholesale portal. Sign-ins last 7 days, and end early if the store changes your access. Sign in again with your email; if the store has removed your access, you won&apos;t get a code.</p>
            <div className="flex shrink-0 gap-3">
              <ButtonLink to={`${base}/sign-in`} size="md" variant="secondary" onClick={dismissSignedOut}>
                Sign in again
              </ButtonLink>
            </div>
          </div>
        )}
        {approved && buyer && (
          <p className="mb-4 flex flex-wrap items-center gap-2 text-body-sm text-ink-muted">
            Signed in as <span className="font-semibold text-ink-strong">{buyer.businessName}</span>
            <span className="rounded-full bg-success-bg px-3 py-1 text-[10px] font-medium uppercase tracking-[0.02em] text-success-ink">Approved buyer</span>
          </p>
        )}
        {children}
        <p className="mt-10 rounded-xl bg-success-bg px-4 py-3 text-body-sm font-semibold text-ink-brand">Secure Paystack payment · Payment before dispatch · Wholesale prices for approved buyers only</p>
      </main>
    </div>
  );
}

function Tag({ tone, children }: { tone: "green" | "blue" | "violet" | "gold" | "grey"; children: ReactNode }) {
  const t = { green: "bg-success-bg text-success-ink", blue: "bg-surface-tint-blue text-ink-brand", violet: "bg-surface-tint-violet text-accent-lavender", gold: "bg-surface-tint-gold text-accent-gold", grey: "bg-surface-pale text-ink-muted" }[tone];
  return <span className={cn("inline-flex w-fit items-center rounded-full px-3 py-1 text-[10px] font-medium uppercase tracking-[0.02em]", t)}>{children}</span>;
}

function Card({ title, subtitle, children, className, aside }: { title: ReactNode; subtitle?: ReactNode; children: ReactNode; className?: string; aside?: ReactNode }) {
  return (
    <section className={cn("flex min-w-0 flex-col rounded-lg border border-line-card bg-surface-card p-5 lg:p-6", className)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="text-[19px] font-semibold leading-7 text-ink-strong">{title}</h2>
          {subtitle && <p className="text-caption text-ink-muted">{subtitle}</p>}
        </div>
        {aside}
      </div>
      <div className="mt-5 flex flex-col gap-4">{children}</div>
    </section>
  );
}

function BarRow({ title, body, tone }: { title: ReactNode; body: ReactNode; tone: "blue" | "violet" | "green" }) {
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

/** A request said the buyer isn't signed in (401) or isn't approved (403). */
function useAccessErrors(error: unknown) {
  const { lostSession } = usePortal();
  const lost = error instanceof ApiError && error.status === 401;
  useEffect(() => {
    if (lost) lostSession();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lost]);
  return { lost, notApproved: errorCode(error) === "not_approved" };
}

// ── Home: products and access ─────────────────────────────────────────────

export function WholesaleHomePage() {
  const { slug, info, approved } = usePortal();
  const products = useWholesaleProducts(slug);
  const list = products.data?.products ?? [];
  const canSeePrices = approved && products.data?.approved !== false;

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3 rounded-2xl bg-surface-tint-blue px-5 py-6 lg:px-7 lg:py-8">
        <Tag tone="violet">Wholesale portal</Tag>
        <h1 className="text-title-lg text-ink-strong lg:text-page-title">Stock your shelves with confidence</h1>
        <p className="max-w-3xl text-body-lg text-ink-muted">{canSeePrices ? "You're an approved buyer. Your bulk prices and volume discounts are shown below." : info.buyerMessage || "Approved buyers unlock bulk pricing and volume discounts."}</p>
        {info.minOrderValue ? <p className="text-body-sm font-semibold text-ink-brand">Orders start at {naira(info.minOrderValue)}, before delivery.</p> : null}
      </section>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">
          <h2 className="sr-only">Products</h2>
          {products.isLoading ? (
            <Loading label="Loading products…" />
          ) : products.error ? (
            <ErrorNote error={products.error} fallback="We couldn't load the wholesale products. Please try again." onRetry={() => void products.refetch()} />
          ) : list.length === 0 ? (
            <ChannelState tag="No products visible" tone="violet" title="Nothing is listed here yet" headingLevel={3}>
              The store hasn&apos;t put any products in its wholesale portal yet. Check back soon, or contact the store.
            </ChannelState>
          ) : (
            <ul className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
              {list.map((p) => (
                <li key={p._id} className="min-w-0">
                  <ProductCard p={p} canBuy={canSeePrices} />
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          {!approved && <AccessCard />}
          <Card title="Wholesale buyer benefits">
            <BarRow tone="violet" title="Business-only pricing" body="Prices shown after buyer approval." />
            <BarRow tone="green" title="Volume discounts" body="Better unit prices at higher quantities." />
            <BarRow tone="blue" title="Bulk order support" body="Order in case packs and multiples." />
          </Card>
        </div>
      </div>
    </div>
  );
}

/** For signed-out visitors: apply, wait for review, or sign in. */
function AccessCard() {
  const { slug, base, info } = usePortal();
  const applied = appliedStore.get(slug);
  if (applied) {
    return (
      <ChannelState tag="Pending review" tone="gold" title="Application sent" role="status" action={{ to: `${base}/sign-in`, label: "Approved already? Sign in" }}>
        We&apos;ll email <span className="break-all font-semibold text-ink-strong">{applied}</span> when {info.storeName} decides. You can browse products now; wholesale prices stay hidden until you&apos;re approved.
      </ChannelState>
    );
  }
  if (info.access === "invite") {
    return (
      <Card title="Invite-only portal" subtitle={`Only buyers ${info.storeName} invites can sign in and see prices.`}>
        <ButtonLink to={`${base}/sign-in`} fullWidth>
          Sign in with an email code
        </ButtonLink>
        <p className="text-caption text-ink-muted">Not invited yet? Contact the store and ask for an invitation.</p>
      </Card>
    );
  }
  return (
    <Card title="Buy wholesale" subtitle="Apply with your business details. Once approved, sign in to see prices and order.">
      <ButtonLink to={`${base}/apply`} fullWidth>
        Apply for wholesale access
      </ButtonLink>
      <ButtonLink to={`${base}/sign-in`} variant="secondary" fullWidth>
        Already approved? Sign in
      </ButtonLink>
    </Card>
  );
}

const ProductImage = ({ p, className }: { p: Pick<WholesaleProduct, "images" | "name">; className?: string }) =>
  p.images[0] ? <img src={p.images[0]} alt={p.name} loading="lazy" className={cn("w-full rounded-md object-cover", className)} /> : <div aria-hidden="true" className={cn("w-full rounded-md bg-surface-tint-blue", className)} />;

function ProductCard({ p, canBuy }: { p: WholesaleProduct; canBuy: boolean }) {
  const { info } = usePortal();
  const terms = termsFor(p, info);
  const price = p.fromPrice ?? p.unitPrice ?? null;
  const tiers = p.tiers ?? [];
  return (
    <article className="flex h-full flex-col gap-3 rounded-lg border border-line-card bg-surface-card p-4">
      <ProductImage p={p} className="aspect-[4/3]" />
      <div className="flex min-w-0 flex-col gap-1">
        <h3 className="text-body-lg font-semibold text-ink-strong">{p.name}</h3>
        {p.category && <p className="text-caption text-ink-muted">{categoryLabel(p.category)}</p>}
        {p.description && <p className="line-clamp-2 text-caption text-ink-muted">{p.description}</p>}
      </div>
      {p.pricesHidden || !canBuy ? (
        <p className="flex items-center gap-2 text-body-sm font-semibold text-ink-muted">
          <IconLock aria-hidden="true" className="size-4 shrink-0" /> Prices shown after buyer approval
        </p>
      ) : price ? (
        <p className="text-title-sm font-semibold text-ink-brand">
          {tiers.length ? "From " : ""}
          {naira(price)} / unit
        </p>
      ) : (
        <p className="text-body-sm font-semibold text-ink-muted">Price on request: contact the store.</p>
      )}
      <div className="flex flex-wrap gap-2">
        {tiers.length > 0 && <Tag tone="green">Volume pricing</Tag>}
        {terms.moq > 1 && <Tag tone="blue">MOQ {count(terms.moq)} units</Tag>}
        {terms.casePack && <Tag tone="violet">Packs of {count(terms.casePack)}</Tag>}
        {!p.inStock && <Tag tone="gold">Out of stock</Tag>}
      </div>
      {canBuy && !p.pricesHidden && tiers.length > 0 && (
        <details className="rounded-md bg-surface-pale px-3 py-2 text-caption">
          <summary className="min-h-11 cursor-pointer content-center font-semibold text-ink-brand">Volume prices</summary>
          <ul className="flex flex-col gap-1 pb-1">
            {tierRanges(tiers).map((t) => (
              <li key={t.minQty} className="flex justify-between gap-3">
                <span className="text-ink-strong">{t.label}</span>
                <span className="font-semibold text-ink-brand">{naira(t.unitPrice)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
      {canBuy && !p.pricesHidden && price ? <AddToOrder p={p} /> : null}
    </article>
  );
}

/** Quantity with +/- in case-pack steps and an "Add to order" button. */
function QtyInput({ name, value, onChange, step, invalid, describedBy }: { name: string; value: string; onChange: (v: string) => void; step: number; invalid?: boolean; describedBy?: string }) {
  const n = Number(value) || 0;
  const bump = (d: number) => onChange(String(Math.max(step, (Math.round(n / step) + d) * step)));
  return (
    <div className="flex items-center gap-2">
      <button type="button" onClick={() => bump(-1)} aria-label={`Fewer ${name}`} className="flex size-11 shrink-0 items-center justify-center rounded-md border border-line-default text-ink-brand hover:bg-surface-pale">
        <IconMinus aria-hidden="true" className="size-4" />
      </button>
      <TextInput
        aria-label={`Quantity of ${name} (units)`}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        inputMode="numeric"
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/[^\d]/g, "").slice(0, 7))}
        className="w-24 text-center"
      />
      <button type="button" onClick={() => bump(1)} aria-label={`More ${name}`} className="flex size-11 shrink-0 items-center justify-center rounded-md border border-line-default text-ink-brand hover:bg-surface-pale">
        <IconPlus aria-hidden="true" className="size-4" />
      </button>
    </div>
  );
}

function AddToOrder({ p }: { p: WholesaleProduct }) {
  const { slug, base, info } = usePortal();
  const cart = useWholesaleCart(slug);
  const terms = termsFor(p, info);
  const inCart = cart.lines.find((l) => l.productId === p._id);
  const [qty, setQty] = useState(String(inCart?.quantity ?? firstValidQty(terms)));
  const [tried, setTried] = useState(false);
  const [added, setAdded] = useState<number | null>(null);
  const problem = qtyProblem(p.name, Number(qty), terms);
  const id = `qty-${p._id}`;

  const add = () => {
    setTried(true);
    if (problem || !p.inStock) return;
    cart.set({ productId: p._id, quantity: Number(qty), name: p.name });
    setAdded(Number(qty));
  };

  if (!p.inStock) return <p className="text-caption text-ink-muted">Out of stock for now. Check back soon.</p>;
  return (
    <div className="mt-auto flex flex-col gap-2 border-t border-line-subtle pt-3">
      <div className="flex flex-wrap items-center gap-3">
        <QtyInput
          name={p.name}
          value={qty}
          onChange={(v) => {
            setQty(v);
            setAdded(null);
          }}
          step={stepFor(terms)}
          invalid={tried && Boolean(problem)}
          describedBy={tried && problem ? id : undefined}
        />
        <Button size="md" onClick={add}>
          {inCart ? "Update order" : "Add to order"}
        </Button>
      </div>
      {tried && problem && (
        <p id={id} role="alert" className="text-caption text-danger">
          {problem}
        </p>
      )}
      {added !== null && !problem && (
        <p role="status" className="text-caption text-success-ink">
          {count(added)} units in your order.{" "}
          <Link to={`${base}/cart`} className="font-semibold underline">
            View order
          </Link>
        </p>
      )}
    </div>
  );
}

// ── Apply ──────────────────────────────────────────────────────────────────

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Server field errors ({ field, errors: [{ field, message }] }). */
function serverFields(err: unknown): Record<string, string> {
  if (!(err instanceof ApiError) || ![400, 409, 422].includes(err.status)) return {};
  const data = err.data as { errors?: Array<{ field: string; message: string }>; field?: string };
  const out: Record<string, string> = {};
  for (const e of data.errors ?? []) if (e.field && !out[e.field]) out[e.field] = e.message;
  if (data.field && !out[data.field]) out[data.field] = err.message;
  return out;
}

export function WholesaleApplyPage() {
  const { slug, base, info, approved } = usePortal();
  const [form, setForm] = useState({ businessName: "", contactName: "", email: "", phone: "", address: "", cacNumber: "", note: "" });
  const [local, setLocal] = useState<Record<string, string>>({});
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  if (approved) return <Navigate to={base} replace />;

  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const fields = { ...serverFields(error), ...local };
  const inviteOnly = info.access === "invite" || errorCode(error) === "invite_only";

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (form.businessName.trim().length < 2) errs.businessName = "Enter your business name.";
    if (!EMAIL.test(form.email.trim())) errs.email = "Enter a valid business email address.";
    setLocal(errs);
    setError(null);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      const body = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v)) as unknown as Parameters<typeof applyForWholesale>[1];
      const res = await applyForWholesale(slug, body);
      appliedStore.set(slug, form.email.trim().toLowerCase());
      setDone(res.message);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
        <ChannelState tag="Pending review" tone="gold" title="Buyer approval pending" role="status" action={{ to: base, label: "Browse products" }}>
          <p>{done}</p>
          <p className="mt-2">Until then you can browse the catalogue, but wholesale prices stay hidden. Once approved, sign in with this email and we&apos;ll send you a code.</p>
        </ChannelState>
      </div>
    );
  }

  if (inviteOnly) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
        <ChannelState tag="Private" tone="violet" title="This portal is invite-only" action={{ to: `${base}/sign-in`, label: "Invited? Sign in" }}>
          {error instanceof ApiError ? error.message : `${info.storeName} only accepts buyers it invites. Contact the store to ask for an invitation.`}
        </ChannelState>
      </div>
    );
  }

  const known = Object.keys(fields).some((k) => k in form);
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <section className="flex flex-col gap-2">
        <h1 className="text-title-lg text-ink-strong lg:text-page-title">Apply for wholesale access</h1>
        <p className="text-body-lg text-ink-muted">{info.storeName} reviews every business before showing wholesale prices. We&apos;ll email you the decision.</p>
      </section>
      <form noValidate onSubmit={(e) => void submit(e)}>
        <Card title="Your business" subtitle="Fields marked * are required.">
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
            <Field label="Business name" required error={fields.businessName}>
              <TextInput autoComplete="organization" value={form.businessName} onChange={set("businessName")} maxLength={120} />
            </Field>
            <Field label="Contact name" error={fields.contactName}>
              <TextInput autoComplete="name" value={form.contactName} onChange={set("contactName")} maxLength={100} />
            </Field>
            <Field label="Business email" required error={fields.email} hint="Your sign-in code and the decision go here.">
              <TextInput type="email" inputMode="email" autoComplete="email" value={form.email} onChange={set("email")} maxLength={120} />
            </Field>
            <Field label="Phone number" error={fields.phone}>
              <TextInput type="tel" autoComplete="tel" placeholder="+234 803 000 0000" value={form.phone} onChange={set("phone")} maxLength={30} />
            </Field>
            <Field label="Business address" error={fields.address} className="md:col-span-2">
              <TextInput autoComplete="street-address" value={form.address} onChange={set("address")} maxLength={300} />
            </Field>
            <Field label="CAC registration number" error={fields.cacNumber} hint="Optional. Helps the store check your business.">
              <TextInput value={form.cacNumber} onChange={set("cacNumber")} maxLength={30} />
            </Field>
            <Field label="Note to the store" error={fields.note} className="md:col-span-2">
              <TextArea rows={3} maxLength={500} placeholder="What you'd like to buy, and how often" value={form.note} onChange={set("note")} />
            </Field>
          </div>
          {!known && <ErrorNote error={error} fallback="We couldn't send your application. Please try again." />}
          <div className="flex flex-col-reverse gap-3 md:flex-row md:justify-end">
            <ButtonLink to={`${base}/sign-in`} variant="secondary">
              Already approved? Sign in
            </ButtonLink>
            <Button type="submit" loading={busy} loadingText="Sending…" className="md:min-w-[204px]">
              Send application
            </Button>
          </div>
        </Card>
      </form>
    </div>
  );
}

// ── Sign in with an emailed code ──────────────────────────────────────────

export function WholesaleSignInPage() {
  const { slug, base, info, approved } = usePortal();
  const { signIn } = useBuyerSignIn(slug);
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = params.get("next") === "cart" ? `${base}/cart` : base;
  const [email, setEmail] = useState(appliedStore.get(slug) ?? "");
  const [step, setStep] = useState<"email" | "code">("email");
  const [code, setCode] = useState("");
  const [sentMessage, setSentMessage] = useState("");
  const [fieldError, setFieldError] = useState<{ email?: string; code?: string }>({});
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  if (approved) return <Navigate to={next} replace />;

  const send = async (e?: FormEvent) => {
    e?.preventDefault();
    setError(null);
    if (!EMAIL.test(email.trim())) return setFieldError({ email: "Enter the email address you applied with." });
    setFieldError({});
    setBusy(true);
    try {
      const res = await requestWholesaleCode(slug, email.trim());
      setSentMessage(res.message);
      setCode("");
      setStep("code");
    } catch (err) {
      const f = serverFields(err);
      if (f.email) setFieldError({ email: f.email });
      else setError(err);
    } finally {
      setBusy(false);
    }
  };

  const verify = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (code.length !== 6) return setFieldError({ code: "Enter the 6-digit code from the email." });
    setFieldError({});
    setBusy(true);
    try {
      const res = await verifyWholesaleCode(slug, email.trim(), code);
      await signIn(res.token);
      navigate(next, { replace: true });
    } catch (err) {
      const f = serverFields(err);
      if (f.code) setFieldError({ code: f.code });
      else setError(err);
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-5">
      <section className="flex flex-col gap-2">
        <h1 className="text-title-lg text-ink-strong lg:text-page-title">Sign in to buy wholesale</h1>
        <p className="text-body-lg text-ink-muted">No password needed. We&apos;ll email a 6-digit code to approved and invited buyers of {info.storeName}.</p>
      </section>
      {step === "email" ? (
        <form noValidate onSubmit={(e) => void send(e)}>
          <Card title="Your business email">
            <Field label="Email address" required error={fieldError.email}>
              <TextInput type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <ErrorNote error={error} fallback="We couldn't send a code just now. Please try again." />
            <Button type="submit" loading={busy} loadingText="Sending code…" fullWidth>
              Email me a code
            </Button>
            {info.access === "approval" ? (
              <p className="text-caption text-ink-muted">
                New here?{" "}
                <Link to={`${base}/apply`} className="font-semibold text-ink-brand hover:underline">
                  Apply for wholesale access
                </Link>
                . If you&apos;ve applied, you&apos;ll get a code once the store approves you.
              </p>
            ) : (
              <p className="text-caption text-ink-muted">This portal is invite-only. Use the email address the store invited.</p>
            )}
          </Card>
        </form>
      ) : (
        <form noValidate onSubmit={(e) => void verify(e)}>
          <Card title="Enter your code">
            <p role="status" className="text-body-sm text-ink-muted">
              {sentMessage}
            </p>
            <p className="text-body-sm text-ink-strong">
              Sent to <span className="break-all font-semibold">{email.trim()}</span>
            </p>
            <div className="flex flex-col gap-2">
              <OtpInput value={code} onChange={setCode} label="6-digit sign-in code" invalid={Boolean(fieldError.code)} describedBy={fieldError.code ? "code-error" : undefined} autoFocus />
              {fieldError.code && (
                <p id="code-error" role="alert" className="text-caption text-danger">
                  {fieldError.code}
                </p>
              )}
            </div>
            <ErrorNote error={error} fallback="We couldn't sign you in just now. Please try again." />
            <Button type="submit" loading={busy} loadingText="Checking…" fullWidth>
              Sign in
            </Button>
            <div className="flex flex-wrap gap-x-5 gap-y-1">
              <button type="button" onClick={() => void send()} disabled={busy} className="min-h-11 text-body-sm font-semibold text-ink-brand hover:underline disabled:opacity-50">
                Send a new code
              </button>
              <button type="button" onClick={() => setStep("email")} className="min-h-11 text-body-sm font-semibold text-ink-brand hover:underline">
                Use a different email
              </button>
            </div>
            <p className="text-caption text-ink-muted">No email? Check spam. Codes only go to buyers the store has approved or invited.</p>
          </Card>
        </form>
      )}
    </div>
  );
}

// ── Cart ───────────────────────────────────────────────────────────────────

/** The items after quantities stop changing for a moment (fewer quote calls). */
function useSettled<T>(value: T, ms = 350): T {
  const [v, setV] = useState(value);
  const key = JSON.stringify(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, ms]);
  return v;
}

/** Cart lines checked against each product's terms (messages only). */
function useCartCheck() {
  const { slug, info, approved } = usePortal();
  const cart = useWholesaleCart(slug);
  const products = useWholesaleProducts(slug);
  const byId = useMemo(() => new Map((products.data?.products ?? []).map((p) => [p._id, p])), [products.data]);
  const problems = new Map<string, string>();
  for (const l of cart.lines) {
    const p = byId.get(l.productId);
    if (products.data && !p) problems.set(l.productId, `${l.name} is no longer in the wholesale catalogue. Remove it to continue.`);
    else if (p) {
      const msg = qtyProblem(p.name, l.quantity, termsFor(p, info));
      if (msg) problems.set(l.productId, msg);
    }
  }
  const settled = useSettled(cart.lines);
  const quote = useWholesaleQuote(slug, settled, approved);
  const pending = JSON.stringify(settled) !== JSON.stringify(cart.lines);
  return { cart, byId, products, problems, quote, pending };
}

const lineProblems = (q: WholesaleQuote | undefined, id: string) => (q?.problems ?? []).filter((p) => p.productId === id);
const orderProblems = (q: WholesaleQuote | undefined) => (q?.problems ?? []).filter((p) => !p.productId);

function SignInToOrder() {
  const { base, info } = usePortal();
  return (
    <ChannelState tag="Approved buyers only" tone="blue" title="Sign in to see prices and order" action={{ to: `${base}/sign-in?next=cart`, label: "Sign in with an email code" }}>
      {info.access === "approval" ? "Wholesale orders are for businesses the store has approved. Apply first if you haven't yet." : "This portal is invite-only. Sign in with the email address the store invited."}
    </ChannelState>
  );
}

function NotApproved() {
  return (
    <ChannelState tag="Pending review" tone="gold" title="Buyer approval pending" role="status">
      Your wholesale access isn&apos;t approved yet. We&apos;ll email you when it is.
    </ChannelState>
  );
}

function Summary({ q, units, children, fetching }: { q: WholesaleQuote | undefined; units: number; children: ReactNode; fetching: boolean }) {
  return (
    <Card title="Order summary" aside={<Tag tone="green">Approved buyer</Tag>}>
      <dl aria-busy={fetching} className="flex flex-col gap-3 text-body-sm">
        <div className="flex justify-between gap-3">
          <dt className="text-ink-muted">Subtotal · {count(q?.units ?? units)} units</dt>
          <dd className="font-semibold text-ink-strong">{q ? naira(q.subtotal) : "…"}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-ink-muted">Delivery (flat fee)</dt>
          <dd className="text-ink-strong">{q ? (q.deliveryFee ? naira(q.deliveryFee) : "Free") : "…"}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-3 border-t border-line-subtle pt-3">
          <dt className="font-semibold text-ink-strong">Total</dt>
          <dd className="text-title-md font-semibold text-ink-brand">{q ? naira(q.total) : "…"}</dd>
        </div>
      </dl>
      {children}
    </Card>
  );
}

export function WholesaleCartPage() {
  const { base, info, approved } = usePortal();
  const navigate = useNavigate();
  const { cart, byId, problems, quote, pending } = useCartCheck();
  const access = useAccessErrors(quote.error);

  if (cart.lines.length === 0) {
    return (
      <div className="flex flex-col gap-5">
        <h1 className="text-title-lg text-ink-strong lg:text-page-title">Your wholesale order</h1>
        <EmptyState icon={<IconShoppingCart className="size-6" />} title="Your wholesale order is empty" body="Add products in case packs or the minimum quantity, then come back here to check out." action={<ButtonLink to={base}>Browse products</ButtonLink>} />
      </div>
    );
  }

  const q = quote.data;
  const clientOk = problems.size === 0;
  const ready = approved && clientOk && q?.ok === true && !pending && !quote.isFetching;
  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-2">
        <h1 className="text-title-lg text-ink-strong lg:text-page-title">Your wholesale order</h1>
        <p className="text-body-lg text-ink-muted">Prices follow your quantities: bigger orders can unlock volume prices.</p>
      </section>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Card title="Order items" subtitle={info.minOrderValue ? `Minimum order ${naira(info.minOrderValue)} before delivery.` : undefined}>
          <ul className="flex flex-col gap-3">
            {cart.lines.map((l) => (
              <CartRow key={l.productId} line={l} product={byId.get(l.productId)} problem={problems.get(l.productId)} server={lineProblems(q, l.productId)} quoteLine={q?.lines.find((x) => x.productId === l.productId)} canPrice={approved} />
            ))}
          </ul>
          {approved && <QuoteNotes q={q} clientOk={clientOk} pending={pending || quote.isFetching} />}
          {!access.lost && !access.notApproved && <ErrorNote error={quote.error} fallback="We couldn't price your order just now. Please try again." onRetry={() => void quote.refetch()} />}
        </Card>
        <div className="flex min-w-0 flex-col gap-5">
          {!approved ? (
            <SignInToOrder />
          ) : access.notApproved ? (
            <NotApproved />
          ) : (
            <Summary q={q} units={cart.units} fetching={quote.isFetching}>
              <Button fullWidth disabled={!ready} onClick={() => navigate(`${base}/checkout`)}>
                Continue to checkout
              </Button>
              {!ready && !quote.isFetching && !pending && <p className="text-caption text-ink-muted">Fix the items marked above to continue.</p>}
            </Summary>
          )}
          <ButtonLink to={base} variant="secondary" fullWidth>
            Keep shopping
          </ButtonLink>
        </div>
      </div>
    </div>
  );
}

function QuoteNotes({ q, clientOk, pending }: { q: WholesaleQuote | undefined; clientOk: boolean; pending: boolean }) {
  if (!q || pending) return null;
  const order = orderProblems(q);
  if (order.length) {
    return (
      <div role="alert" className="flex flex-col gap-1 rounded-lg bg-surface-tint-gold px-4 py-3 text-body-sm text-ink-strong">
        {order.map((p: QuoteProblem, i) => (
          <p key={i}>{p.message}</p>
        ))}
      </div>
    );
  }
  if (q.ok && clientOk) {
    return (
      <p role="status" className="rounded-lg bg-success-bg px-4 py-3 text-body-sm text-success-ink">
        Minimum quantities and case packs are satisfied.
      </p>
    );
  }
  return null;
}

function CartRow({ line, product, problem, server, quoteLine, canPrice }: { line: CartLine; product?: WholesaleProduct; problem?: string; server: QuoteProblem[]; quoteLine?: WholesaleQuote["lines"][number]; canPrice: boolean }) {
  const { slug, info } = usePortal();
  const cart = useWholesaleCart(slug);
  const [qty, setQty] = useState(String(line.quantity));
  useEffect(() => setQty(String(line.quantity)), [line.quantity]);
  const terms = product ? termsFor(product, info) : { moq: 1, casePack: null };
  const message = problem ?? server[0]?.message;
  const id = `line-${line.productId}`;
  const change = (v: string) => {
    setQty(v);
    const n = Number(v);
    if (Number.isInteger(n) && n > 0) cart.set({ ...line, quantity: n });
  };
  return (
    <li className="flex flex-col gap-3 rounded-lg border border-line-card bg-surface-pale p-3 md:flex-row md:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        {product ? <ProductImage p={product} className="size-14 shrink-0" /> : <div aria-hidden="true" className="size-14 shrink-0 rounded-md bg-surface-tint-blue" />}
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="text-body-sm font-semibold text-ink-strong">{line.name}</p>
          <p className="text-caption text-ink-muted">
            {count(line.quantity)} units
            {terms.casePack && line.quantity % terms.casePack === 0 ? ` · ${count(line.quantity / terms.casePack)} cases` : ""}
            {terms.moq > 1 ? ` · min ${count(terms.moq)}` : ""}
          </p>
          {canPrice && quoteLine && (
            <p className="text-caption font-semibold text-ink-brand">
              {naira(quoteLine.unitPrice)} / unit · {naira(quoteLine.total)}
            </p>
          )}
          {message && (
            <p id={id} role="alert" className="text-caption text-danger">
              {message}
            </p>
          )}
        </div>
      </div>
      <div className="flex items-center gap-2">
        <QtyInput name={line.name} value={qty} onChange={change} step={stepFor(terms)} invalid={Boolean(message)} describedBy={message ? id : undefined} />
        <button type="button" onClick={() => cart.remove(line.productId)} aria-label={`Remove ${line.name}`} className="flex size-11 shrink-0 items-center justify-center rounded-md text-ink-muted hover:bg-surface-card hover:text-danger">
          <IconTrash aria-hidden="true" className="size-5" />
        </button>
      </div>
    </li>
  );
}

// ── Checkout ──────────────────────────────────────────────────────────────

export function WholesaleCheckoutPage() {
  const { slug, base, buyer, approved } = usePortal();
  const { cart, problems, quote, pending } = useCartCheck();
  const access = useAccessErrors(quote.error);
  const [form, setForm] = useState({ deliveryAddress: "", city: "", state: "", customerPhone: "", notes: "" });
  const [fieldError, setFieldError] = useState<Record<string, string>>({});
  const [error, setError] = useState<unknown>(null);
  const [paying, setPaying] = useState(false);
  const submitted = useRef(false);
  const payError = useAccessErrors(error);

  if (!approved) {
    return (
      <div className="mx-auto w-full max-w-2xl">
        <SignInToOrder />
      </div>
    );
  }
  if (cart.lines.length === 0 && !submitted.current) return <Navigate to={`${base}/cart`} replace />;

  const q = quote.data;
  const itemsOk = problems.size === 0 && q?.ok === true && !pending;
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const pay = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (form.deliveryAddress.trim().length < 5) return setFieldError({ deliveryAddress: "Enter the delivery address." });
    setFieldError({});
    setPaying(true);
    try {
      const body = { items: cart.lines.map(({ productId, quantity }) => ({ productId, quantity })), ...Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v)) } as Parameters<typeof checkoutWholesale>[1];
      const res = await checkoutWholesale(slug, body);
      submitted.current = true;
      payingStore.set(slug, { reference: res.reference, trackingNo: res.order.trackingNo, email: res.order.customerEmail });
      browser.go(res.authorizationUrl);
    } catch (err) {
      setPaying(false);
      const f = serverFields(err);
      if (f.deliveryAddress) setFieldError({ deliveryAddress: f.deliveryAddress });
      else setError(err);
      if (f.items) void quote.refetch();
    }
  };

  const unavailable = isPaymentsUnavailable(error);
  const itemsError = error instanceof ApiError && (serverFields(error).items || error.status === 409);
  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-2">
        <h1 className="text-title-lg text-ink-strong lg:text-page-title">Wholesale checkout</h1>
        <p className="text-body-lg text-ink-muted">Your order is priced using your approved buyer terms.</p>
      </section>
      <form noValidate onSubmit={(e) => void pay(e)} className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Card title="Business buyer checkout" subtitle="Payment is due before dispatch.">
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-1">
              <span className="text-body-sm text-ink-muted">Business name</span>
              <span className="break-words text-body-lg font-semibold text-ink-strong">{buyer?.businessName}</span>
            </div>
            <div className="flex min-w-0 flex-col gap-1">
              <span className="text-body-sm text-ink-muted">Buyer email</span>
              <span className="break-all text-body-lg font-semibold text-ink-strong">{buyer?.email}</span>
            </div>
          </div>
          <div className="flex flex-col gap-3">
            <h3 className="text-body-lg font-semibold text-ink-strong">Order items</h3>
            {quote.isLoading ? (
              <Loading label="Pricing your order…" />
            ) : (
              <ul className="flex flex-col gap-3">
                {(q?.lines ?? []).map((l) => (
                  <li key={l.productId} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line-card bg-surface-pale px-4 py-3">
                    <span className="flex min-w-0 flex-col">
                      <span className="text-body-sm font-semibold text-ink-strong">{l.name}</span>
                      <span className="text-caption text-ink-muted">
                        {count(l.quantity)} units{l.cases ? ` · ${count(l.cases)} cases` : ""}
                      </span>
                    </span>
                    <span className="text-body-sm font-semibold text-ink-brand">{naira(l.unitPrice)} / unit</span>
                  </li>
                ))}
              </ul>
            )}
            {!access.lost && !access.notApproved && <ErrorNote error={quote.error} fallback="We couldn't price your order just now. Please try again." onRetry={() => void quote.refetch()} />}
            {access.notApproved && <NotApproved />}
            {q && !itemsOk && !pending && !quote.isFetching ? (
              <div role="alert" className="flex flex-col gap-2 rounded-lg bg-surface-tint-gold px-4 py-3 text-body-sm text-ink-strong">
                <p>{[...problems.values()][0] ?? q.problems[0]?.message ?? "Your order needs a change before you can pay."}</p>
                <Link to={`${base}/cart`} className="font-semibold text-ink-brand underline">
                  Review your order
                </Link>
              </div>
            ) : q && itemsOk ? (
              <p role="status" className="rounded-lg bg-success-bg px-4 py-3 text-body-sm text-success-ink">
                Minimum quantities and case packs are satisfied.
              </p>
            ) : null}
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
            <Field label="Delivery address" required error={fieldError.deliveryAddress} className="md:col-span-2">
              <TextInput autoComplete="street-address" value={form.deliveryAddress} onChange={set("deliveryAddress")} maxLength={300} />
            </Field>
            <Field label="City">
              <TextInput autoComplete="address-level2" value={form.city} onChange={set("city")} maxLength={80} />
            </Field>
            <Field label="State">
              <TextInput autoComplete="address-level1" value={form.state} onChange={set("state")} maxLength={80} />
            </Field>
            <Field label="Phone for delivery" hint="Optional if the store already has it.">
              <TextInput type="tel" autoComplete="tel" placeholder="+234 803 000 0000" value={form.customerPhone} onChange={set("customerPhone")} maxLength={30} />
            </Field>
            <Field label="Order note" className="md:col-span-2">
              <TextArea rows={2} maxLength={500} placeholder="Optional delivery or packing instructions" value={form.notes} onChange={set("notes")} />
            </Field>
          </div>
          <p className="text-caption text-ink-muted">Payment due before dispatch · Delivery is the store&apos;s flat fee, shown in the summary.</p>
        </Card>
        <div className="flex min-w-0 flex-col gap-5">
          <Summary q={q} units={cart.units} fetching={quote.isFetching}>
            <div className="rounded-lg bg-surface-tint-blue px-4 py-4">
              <p className="text-body-sm font-semibold text-ink-brand">Wholesale payment terms</p>
              <p className="mt-2 text-caption text-ink-strong">Payment is required before dispatch. Delivery is a flat fee set by the store, and there&apos;s no separate tax line.</p>
            </div>
            {unavailable ? (
              <p role="alert" className="rounded-lg bg-surface-tint-gold px-4 py-3 text-body-sm text-ink-strong">
                Online payment isn&apos;t available for this store right now. Contact the store to place your order.
              </p>
            ) : (
              <Button type="submit" fullWidth disabled={!itemsOk || quote.isFetching} loading={paying} loadingText="Opening Paystack…">
                Continue to payment
              </Button>
            )}
            {!unavailable && !payError.lost && !payError.notApproved && !itemsError && <ErrorNote error={error} fallback="We couldn't start your payment. You haven't been charged. Please try again." />}
            {itemsError && error instanceof ApiError && (
              <p role="alert" className="text-body-sm text-danger">
                {describeError(error, "Something in your order changed. Review it and try again.").message}{" "}
                <Link to={`${base}/cart`} className="font-semibold underline">
                  Review your order
                </Link>
              </p>
            )}
            {payError.notApproved && <NotApproved />}
            <PayTermsNote absolute />
            <p className="text-center text-caption text-ink-muted">Secure Paystack checkout · Order confirmation sent by email</p>
          </Summary>
        </div>
      </form>
    </div>
  );
}

// ── Payment result and order confirmation ─────────────────────────────────

export function WholesalePaymentPage() {
  const { slug, base, info } = usePortal();
  const [params] = useSearchParams();
  const saved = payingStore.get(slug);
  const reference = params.get("reference") ?? params.get("trxref") ?? saved?.reference ?? "";
  const cart = useWholesaleCart(slug);
  const [state, setState] = useState<{ status: "checking" | "paid" | "failed" | "pending" | "refunded" | "missing"; order?: PublicOrder }>({ status: reference ? "checking" : "missing" });
  const [error, setError] = useState<unknown>(null);
  const [retrying, setRetrying] = useState(false);
  const tries = useRef(0);

  const check = async () => {
    setError(null);
    setState((s) => ({ ...s, status: "checking" }));
    try {
      const res = await verifyStorePayment(slug, reference);
      const status = res.status as "paid" | "failed" | "pending" | "refunded";
      setState({ status, order: res.order });
      if (status === "paid") {
        cart.clear();
        payingStore.clear(slug);
      }
      if (status === "pending" && tries.current < 2) {
        tries.current += 1;
        setTimeout(() => void check(), 4000);
      }
    } catch (err) {
      setError(err);
      setState((s) => ({ ...s, status: err instanceof ApiError && err.status === 404 ? "missing" : "pending" }));
    }
  };
  useEffect(() => {
    if (reference) void check();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reference]);

  const retry = async () => {
    const o = state.order;
    if (!o) return;
    setError(null);
    setRetrying(true);
    try {
      const res = await retryStorePayment(slug, o.trackingNo, o.customerEmail);
      browser.go(res.authorizationUrl);
    } catch (err) {
      setRetrying(false);
      setError(err);
    }
  };

  if (state.status === "checking" && !state.order) return <Loading label="Checking your payment…" />;
  if (state.status === "missing") {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
        <ChannelState tag="Payment" tone="gold" title="We couldn't find this payment" action={{ to: `/s/${slug}/track`, label: "Track an order" }}>
          If you were charged, your receipt email has your order number.
        </ChannelState>
      </div>
    );
  }
  const o = state.order;
  const title = state.status === "paid" ? "Order confirmed" : state.status === "failed" ? "Payment not completed" : state.status === "refunded" ? "Payment refunded" : "Verifying your payment";
  const line =
    state.status === "paid"
      ? `Thanks. ${info.storeName} has your wholesale order and will dispatch it after preparing it.`
      : state.status === "failed"
        ? "You weren't charged for this attempt. Your items are held for a short time, so you can try again."
        : state.status === "refunded"
          ? "This payment arrived after the order had closed, so it's being refunded to you."
          : "This usually takes a few seconds. Don't pay twice.";
  const rows: Array<[string, ReactNode]> = o
    ? [
        ["Order", o.trackingNo],
        ["Items", count(o.items.reduce((s, i) => s + i.quantity, 0)) + " units"],
        [state.status === "paid" ? "Total paid" : "Amount", naira(o.total)],
        ["Receipt", <span key="r" className="break-all">{o.customerEmail}</span>],
        ["Deliver to", [o.deliveryAddress, o.city, o.state].filter(Boolean).join(", ")],
      ]
    : [];
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <section className={cn("flex flex-col gap-2 rounded-2xl px-5 py-6 lg:px-7", state.status === "paid" ? "bg-success-bg" : "bg-surface-pale")}>
        {state.status === "paid" && <Tag tone="green">Payment received</Tag>}
        <h1 className="text-title-lg text-ink-strong lg:text-page-title">{title}</h1>
        <p className="text-body-lg text-ink-muted">{line}</p>
      </section>
      <section aria-live="polite" className="rounded-lg border border-line-card bg-surface-card p-5 lg:p-6">
        <DetailRows rows={rows} />
        <ErrorNote error={error} fallback="Something went wrong. Please try again." className="mt-4" />
        {state.status === "paid" && <p className="mt-4 text-body-sm text-ink-muted">A receipt and tracking details were sent by email.</p>}
        <div className="mt-5 flex flex-col gap-3 md:flex-row">
          {state.status === "paid" && o && <ButtonLink to={`/s/${slug}/track?order=${encodeURIComponent(o.trackingNo)}`}>Track order</ButtonLink>}
          {state.status === "failed" && o && (
            <Button onClick={() => void retry()} loading={retrying} loadingText="Opening Paystack…">
              Retry payment
            </Button>
          )}
          {(state.status === "pending" || state.status === "checking") && (
            <Button onClick={() => void check()} loading={state.status === "checking"} loadingText="Checking…">
              Check payment status
            </Button>
          )}
          <ButtonLink to={base} variant="secondary">
            Back to wholesale products
          </ButtonLink>
        </div>
      </section>
    </div>
  );
}
