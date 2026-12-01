import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  IconArrowRight,
  IconBarcode,
  IconBuildingBank,
  IconBuildingStore,
  IconBuildingWarehouse,
  IconCalendarCheck,
  IconChartBar,
  IconCheck,
  IconChevronDown,
  IconCreditCard,
  IconCrown,
  IconDevices,
  IconFileCheck,
  IconKey,
  IconListCheck,
  IconLock,
  IconPackage,
  IconReceipt,
  IconRocket,
  IconSearch,
  IconShieldCheck,
  IconShoppingBag,
  IconSparkles,
  IconStarFilled,
  IconTrendingUp,
  IconTruckDelivery,
  IconUserPlus,
  IconUsersGroup,
  IconWallet,
  IconX,
} from "@tabler/icons-react";
import { ButtonLink } from "@/components/ui/Button";
import { useAuth } from "@/lib/auth/AuthProvider";
import { pendingNext } from "@/lib/auth/pending";
import { ErrorNote } from "@/components/feedback/ErrorNote";
import { cn } from "@/lib/cn";
import { naira } from "@/lib/format";
import { FEATURE_LABELS } from "@/lib/subscription/api";
import { usePublicReviews } from "@/lib/reviews/api";
import { usePublicPlans, usePublicStats, type PublicPlans } from "@/lib/landing/api";
import { AuthCtas, Container, PublicLayout, reducedMotion } from "./PublicLayout";
import { FaqAccordion } from "./FaqAccordion";
import { FEATURED_FAQS } from "./faq";
import { Avatar } from "@/components/ui/Avatar";
import { FeliAvatar } from "@/components/feli/FeliAvatar";
import { IPHONE, IPHONE_APP_HEIGHT, IPhoneFrame, type PhoneChrome } from "./IPhoneFrame";

import heroImg from "@/assets/landing/hero.webp";
import heroSmImg from "@/assets/landing/hero-sm.webp";

// Product screenshots: the REAL app with the invented "Adunni Fashion House"
// sample data (scripts/marketing/screenshots.mjs, no real customer data).
// Desktop: 1280 x 800 at 1.5x; phone: the iPhone 18 Pro Max viewport below
// its status bar at 2x. WebP only, lazy below the fold.
const shots = import.meta.glob<string>("../../assets/landing/screens/*.webp", { eager: true, import: "default", query: "?url" });
const shotUrl = (name: string, kind: "desktop" | "phone") => shots[`../../assets/landing/screens/${name}-${kind}.webp`] ?? "";
// Per phone screen: status bar colour and glyph tone, measured at capture time.
const phoneChrome = (Object.values(import.meta.glob<Record<string, PhoneChrome>>("../../assets/landing/screens/phone-chrome.json", { eager: true, import: "default" }))[0] ?? {});
const collage = Object.entries(import.meta.glob<string>("../../assets/landing/collage-*.webp", { eager: true, import: "default", query: "?url" }))
  .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
  .map(([, url]) => url);

// ── Motion helpers ────────────────────────────────────────────────────────

/**
 * Adds .lp-in to [data-reveal] elements as they scroll into view, including
 * elements added later (pricing, FAQ and reviews arrive from the API), so
 * nothing can stay hidden.
 */
function useReveal(root: React.RefObject<HTMLElement>) {
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const all = () => [...el.querySelectorAll<HTMLElement>("[data-reveal]:not(.lp-in)")];
    if (typeof IntersectionObserver === "undefined" || typeof MutationObserver === "undefined" || reducedMotion()) {
      el.classList.add("lp-js");
      const show = () => all().forEach((i) => i.classList.add("lp-in"));
      show();
      if (typeof MutationObserver === "undefined") return;
      const mo = new MutationObserver(show);
      mo.observe(el, { childList: true, subtree: true });
      return () => mo.disconnect();
    }
    el.classList.add("lp-js");
    const seen = new WeakSet<Element>();
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("lp-in"); io.unobserve(e.target); } }),
      { rootMargin: "0px 0px -5% 0px", threshold: 0.05 }
    );
    const watch = () => all().forEach((i) => { if (!seen.has(i)) { seen.add(i); io.observe(i); } });
    watch();
    const mo = new MutationObserver(watch);
    mo.observe(el, { childList: true, subtree: true });
    return () => { io.disconnect(); mo.disconnect(); };
  }, [root]);
}

/** Counts up to a REAL number once visible (instant for reduced motion). */
function CountUp({ to, suffix = "" }: { to: number; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reducedMotion() || typeof IntersectionObserver === "undefined") { setN(to); return; }
    let raf = 0;
    const io = new IntersectionObserver(([e]) => {
      if (!e?.isIntersecting) return;
      io.disconnect();
      const start = performance.now();
      const tick = (t: number) => {
        const p = Math.min(1, (t - start) / 1200);
        setN(Math.round(to * (1 - Math.pow(1 - p, 3))));
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [to]);
  return <span ref={ref} className="tabular-nums">{n.toLocaleString("en-NG")}{suffix}</span>;
}

// ── Frames ────────────────────────────────────────────────────────────────

function Shot({ name, kind, alt }: { name: string; kind: "desktop" | "phone"; alt: string }) {
  const [w, h] = kind === "desktop" ? [1280, 800] : [IPHONE.width, IPHONE_APP_HEIGHT];
  return <img src={shotUrl(name, kind)} alt={alt} width={w} height={h} loading="lazy" decoding="async" className="block h-auto w-full" />;
}

function BrowserFrame({ name, alt, path, className }: { name: string; alt: string; path: string; className?: string }) {
  return (
    <figure className={cn("relative overflow-hidden rounded-xl border border-line-card bg-surface-card shadow-floating", className)}>
      <div className="flex items-center gap-2 border-b border-line-subtle bg-surface-pale px-3 py-2" aria-hidden="true">
        <span className="size-2.5 rounded-full bg-danger/70" />
        <span className="size-2.5 rounded-full bg-warning/70" />
        <span className="size-2.5 rounded-full bg-success/70" />
        <span className="ml-2 min-w-0 truncate rounded-sm bg-surface-card px-2 py-0.5 text-micro text-ink-muted">bimanage.com{path}</span>
      </div>
      <Shot name={name} kind="desktop" alt={alt} />
    </figure>
  );
}

function PhoneFrame({ name, alt, className }: { name: string; alt: string; className?: string }) {
  return (
    <IPhoneFrame chrome={phoneChrome[name]} className={cn("max-w-[18rem]", className)}>
      <Shot name={name} kind="phone" alt={alt} />
    </IPhoneFrame>
  );
}

// ── Shared bits ───────────────────────────────────────────────────────────

function SectionTitle({ id, eyebrow, title, subtitle, light }: { id?: string; eyebrow?: string; title: string; subtitle?: string; light?: boolean }) {
  return (
    <div className="mx-auto max-w-[46rem] text-center" data-reveal>
      {eyebrow && <p className={cn("text-caption font-semibold uppercase tracking-wide", light ? "text-ink-on-brand-accent" : "text-ink-brand")}>{eyebrow}</p>}
      <h2 id={id} className={cn("mt-2 text-title-lg md:text-page-title", light ? "text-ink-on-brand" : "text-ink-strong")}>{title}</h2>
      {subtitle && <p className={cn("mt-3 text-body-lg", light ? "text-ink-on-brand-muted" : "text-ink-muted")}>{subtitle}</p>}
    </div>
  );
}

function Check({ children, light }: { children: React.ReactNode; light?: boolean }) {
  return (
    <li className={cn("flex gap-2 text-body-sm", light ? "text-ink-on-brand-muted" : "text-ink-strong")}>
      <IconCheck aria-hidden="true" className={cn("mt-0.5 size-4 shrink-0", light ? "text-ink-on-brand-accent" : "text-success")} stroke={2.5} />
      <span className="min-w-0">{children}</span>
    </li>
  );
}

/** In-app links: straight there when signed in; otherwise sign up first (and land on it after onboarding where allowed, see pendingNext). */
function AppLink({ path, children }: { path: string; children: React.ReactNode }) {
  const signedIn = useAuth().status === "authenticated";
  return (
    <Link to={signedIn ? path : "/register"} onClick={signedIn ? undefined : () => pendingNext.set(path)} className="inline-flex min-h-11 items-center gap-1.5 text-action font-semibold text-ink-brand hover:underline">
      {children} <IconArrowRight aria-hidden="true" className="size-4" />
    </Link>
  );
}

// ── Hero ──────────────────────────────────────────────────────────────────

// Hero trust row: short, TRUE facts only.
//   14-day free trial: backend onboardingController.startTrial (+14 days), FAQ "How does the free trial work?"
//   Paystack: backend src/utils/paystack.js (store checkout, subscriptions, escrow), Trust section below
//   Phone and laptop: every screen is checked at 360 to 1440px (scripts/check-layout.mjs)
const HERO_TRUST = [
  { icon: IconCalendarCheck, text: "14-day free trial" },
  { icon: IconCreditCard, text: "Payments through Paystack" },
  { icon: IconDevices, text: "Works on phone and laptop" },
] as const;

// Floating "live" cards beside the hero text. Sample values, styled like the
// app's cards; the whole cluster is decorative (aria-hidden), so screen
// readers never hear made-up amounts.
type HeroCard = { key: string; icon?: typeof IconReceipt; tone?: string; title: string; value?: string; meta: string; live?: boolean };
const HERO_CARDS: HeroCard[] = [
  { key: "order", icon: IconShoppingBag, tone: "bg-kpi-orders-bg text-kpi-orders-fg", title: "New order", value: "₦45,000", meta: "Paid online · just now", live: true },
  { key: "stock", icon: IconPackage, tone: "bg-kpi-stock-bg text-kpi-stock-fg", title: "Low stock: Ankara dress", meta: "3 left · time to restock" },
  { key: "payout", icon: IconBuildingBank, tone: "bg-success-bg text-success-ink", title: "Payout sent to your bank", value: "₦120,000", meta: "Today, 10:42" },
  { key: "feli", title: "FELI suggested 3 tasks", meta: "Waiting for your approval" },
];

function HeroCardView({ c, compact }: { c: HeroCard; compact?: boolean }) {
  const Icon = c.icon;
  return (
    <div className={cn("lp-hcard flex items-center gap-3 rounded-xl border border-line-card bg-surface-card text-left shadow-floating", compact ? "h-full p-2.5" : "p-3.5")}>
      {Icon ? (
        <span className={cn("flex shrink-0 items-center justify-center rounded-md", c.tone, compact ? "size-8" : "size-10")}>
          <Icon className={compact ? "size-4" : "size-5"} />
        </span>
      ) : (
        <FeliAvatar size={compact ? "sm" : "md"} decorative />
      )}
      <span className="min-w-0 flex-1">
        <span className={cn("flex items-center gap-1.5 font-semibold text-ink-strong", compact ? "text-caption" : "text-body-sm")}>
          {c.live && <span className="lp-live-dot size-2 shrink-0 rounded-full bg-success" />}
          <span className="min-w-0">{c.title}</span>
        </span>
        {!compact && <span className="mt-0.5 block text-caption text-ink-muted">{c.meta}</span>}
        {compact && c.value && <span className="block text-caption text-ink-muted">{c.value}</span>}
      </span>
      {!compact && c.value && <span className="shrink-0 text-body-sm font-semibold tabular-nums text-ink-brand">{c.value}</span>}
    </div>
  );
}

/** Desktop: four cards, staggered in, each floating on its own slow loop. */
function HeroCards() {
  return (
    <div className="lp-hcards relative hidden flex-col gap-4 lg:flex" aria-hidden="true">
      {HERO_CARDS.map((c, i) => (
        <div key={c.key} className={cn("lp-rise w-[19rem]", i % 2 ? "ml-10" : "ml-0", i === 3 && "lp-hcard-extra")} style={{ ["--lp-delay" as string]: `${420 + i * 160}ms` }}>
          <div className="lp-hcard-float" style={{ ["--lp-fdur" as string]: `${5.5 + i * 0.7}s`, ["--lp-fdelay" as string]: `${1.4 + i * 0.45}s` }}>
            <HeroCardView c={c} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Phones and tablets: two small cards under the buttons (short phones: the order card only, so the Talk to FELI bubble covers nothing). */
function HeroCardsCompact() {
  const pick = HERO_CARDS.filter((c) => c.key === "order" || c.key === "feli");
  return (
    <div className="mt-6 grid max-w-[26rem] grid-cols-2 gap-3 lg:hidden" aria-hidden="true">
      {pick.map((c, i) => (
        <div key={c.key} data-hcard={c.key} className={cn("lp-rise h-full min-w-0", c.key === "feli" && "lp-hcard-short-hide")} style={{ ["--lp-delay" as string]: `${420 + i * 160}ms` }}>
          <div className="lp-hcard-float h-full" style={{ ["--lp-fdur" as string]: `${5.5 + i * 0.9}s`, ["--lp-fdelay" as string]: `${1.4 + i * 0.5}s` }}>
            <HeroCardView c={c} compact />
          </div>
        </div>
      ))}
    </div>
  );
}

function Hero() {
  return (
    // Full-bleed hero, on its own: the Figma city photo across the whole
    // width, a navy shade for legible text, the headline, the buttons and a
    // trust row; on desktop a cluster of sample "live" cards on the right.
    <section className="lp-hero-full relative isolate flex items-center overflow-hidden bg-brand-navy text-ink-on-brand">
      <picture>
        <source media="(min-width: 768px)" srcSet={heroImg} />
        <img src={heroSmImg} alt="" width={1600} height={809} fetchPriority="high" decoding="async" className="absolute inset-0 -z-20 h-full w-full object-cover" />
      </picture>
      <div className="lp-hero-shade absolute inset-0 -z-10" aria-hidden="true" />
      <Container className="lp-hero-pad w-full py-12 md:py-20 lg:py-14">
        <div className="lp-hero-inner grid grid-cols-[minmax(0,1fr)] items-center gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
          <div className="max-w-[42rem]">
            <p className="lp-rise inline-flex max-w-full items-center gap-2 rounded-full bg-brand-navy-panel py-1 pl-1 pr-3 text-body-sm text-ink-on-brand ring-1 ring-line-on-brand" style={{ ["--lp-delay" as string]: "0ms" }}>
              <FeliAvatar size="xs" decorative />
              <span className="rounded-full bg-surface-tint-feli px-2 text-caption font-semibold text-ink-brand">New</span>
              <span className="min-w-0">Meet FELI, your AI business assistant</span>
            </p>
            <h1 className="lp-rise mt-5 text-title-lg md:text-display lg:text-hero" style={{ ["--lp-delay" as string]: "60ms" }}>
              Sell more, stay in stock and get paid, from one place
            </h1>
            <p className="lp-rise mt-4 text-body-lg text-ink-on-brand-muted" style={{ ["--lp-delay" as string]: "160ms" }}>
              BiManage brings your online store, wholesale buyers, stock, invoices, payouts and supplier buying into one app, so you spend less time on admin and more time growing. Built for Nigerian businesses.
            </p>
            <div className="lp-rise mt-6 flex flex-wrap gap-3" style={{ ["--lp-delay" as string]: "260ms" }}>
              <AuthCtas />
            </div>
            <ul aria-label="Why it's easy to start" className="lp-rise mt-5 flex flex-wrap gap-x-5 gap-y-2 text-body-sm text-ink-on-brand-muted" style={{ ["--lp-delay" as string]: "340ms" }}>
              {HERO_TRUST.map((t) => {
                const Icon = t.icon;
                return (
                  <li key={t.text} className="flex items-center gap-1.5">
                    <Icon aria-hidden="true" className="size-4 shrink-0 text-ink-on-brand-accent" />
                    {t.text}
                  </li>
                );
              })}
            </ul>
            <HeroCardsCompact />
          </div>
          <HeroCards />
        </div>
      </Container>
      <a href="#lp-dashboard" aria-label="Scroll to the dashboard" className="lp-scroll-hint absolute bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 flex size-11 -translate-x-1/2 items-center justify-center rounded-full text-ink-on-brand-muted hover:text-ink-on-brand md:bottom-6">
        <IconChevronDown aria-hidden="true" className="size-7" />
      </a>
    </section>
  );
}

// ── Dashboard ─────────────────────────────────────────────────────────────

// The dashboard's own views (src/pages/app/DashboardPage.tsx: All channels,
// Retail, Wholesale, shown when a business sells on both channels).
const DASH_VIEWS = [
  { key: "dashboard", label: "Combined", alt: "The BiManage business dashboard: revenue, orders, active channels and low stock across retail and wholesale." },
  { key: "dashboard-retail", label: "Retail", alt: "The BiManage retail dashboard: retail revenue, orders and average order value." },
  { key: "dashboard-wholesale", label: "Wholesale", alt: "The BiManage wholesale dashboard: bulk orders, trade buyers and wholesale revenue." },
] as const;

function DashboardPreview() {
  const [view, setView] = useState(0);
  const v = DASH_VIEWS[view] ?? DASH_VIEWS[0];
  return (
    // The real dashboard, in its own white section right after the hero:
    // desktop frame with its Combined / Retail / Wholesale views, and the
    // phone version beside it on wide screens (phones see the phone only).
    <section id="lp-dashboard" aria-labelledby="lp-dashboard-h" className="scroll-mt-20 bg-surface-card py-16 lg:py-24">
      <Container>
        <div className="mx-auto max-w-[46rem] text-center" data-reveal>
          <h2 id="lp-dashboard-h" className="text-title-lg text-ink-strong md:text-page-title">Everything your business needs, in one dashboard</h2>
          <p className="mt-3 text-body-lg text-ink-muted">See revenue, orders, stock and channel performance at a glance. Sell retail and wholesale? Look at both together or one at a time.</p>
        </div>
        <div className="mt-8 flex justify-center max-md:hidden" data-reveal>
          <div role="tablist" aria-label="Dashboard view" className="flex rounded-md bg-surface-page p-1 shadow-card">
            {DASH_VIEWS.map((d, i) => (
              <button key={d.key} type="button" role="tab" aria-selected={i === view} onClick={() => setView(i)} className={cn("min-h-11 rounded-sm px-5 text-action font-semibold", i === view ? "bg-brand-navy text-ink-on-brand" : "text-ink-muted hover:text-ink-strong")}>
                {d.label}
              </button>
            ))}
          </div>
        </div>
        <div className="mx-auto mt-8 flex max-w-[72rem] items-end justify-center gap-8" data-reveal style={{ ["--lp-delay" as string]: "120ms" }}>
          <div role="tabpanel" aria-label={`${v.label} dashboard`} className="lp-float min-w-0 flex-1 max-md:hidden">
            <div key={v.key} className="lp-fade">
              <BrowserFrame name={v.key} path="/dashboard" alt={v.alt} />
            </div>
          </div>
          <PhoneFrame name="dashboard" alt="The BiManage dashboard on a phone." className="w-full shrink-0 md:hidden lg:block lg:w-[15rem]" />
        </div>
      </Container>
    </section>
  );
}

function RealNumbers() {
  const { data } = usePublicStats();
  if (!data) return null;
  const items = [
    data.businesses.show && { label: "businesses on BiManage", value: data.businesses.count },
    data.storesLive.show && { label: "online stores live", value: data.storesLive.count },
    data.ordersProcessed.show && { label: "orders processed", value: data.ordersProcessed.count },
  ].filter(Boolean) as Array<{ label: string; value: number }>;
  if (!items.length) return null;
  return (
    <section aria-label="BiManage in numbers" className="border-b border-line-subtle bg-surface-card py-10">
      <Container className="grid grid-cols-[minmax(0,1fr)] gap-6 text-center md:grid-cols-3">
        {items.map((i) => (
          <div key={i.label} data-reveal>
            <p className="text-page-title text-ink-brand"><CountUp to={i.value} /></p>
            <p className="mt-1 text-body text-ink-muted">{i.label}</p>
          </div>
        ))}
      </Container>
    </section>
  );
}

// ── Who it's for ──────────────────────────────────────────────────────────

// TRUE claims only: selling channels (retail, wholesale or both; PRs #87, #93),
// BiSupplyNet buying and selling (#91), Start a Business (#90).
const AUDIENCES = [
  {
    key: "retail", icon: IconShoppingBag, title: "Retailers",
    body: "Sell to shoppers in person and online, and always know what's on the shelf.",
    points: ["Your own online store with Paystack checkout", "Stock that updates with every sale", "Restock from verified suppliers"],
  },
  {
    key: "wholesale", icon: IconBuildingWarehouse, title: "Wholesalers and distributors",
    body: "Take bulk orders from approved business buyers without the back and forth.",
    points: ["A wholesale portal with prices for approved buyers only", "Minimum quantities, case packs and volume prices", "Sell to other businesses on BiSupplyNet"],
  },
  {
    key: "both", icon: IconBuildingStore, title: "Retail and wholesale",
    body: "Run both channels from one catalogue and one stock record.",
    points: ["Retail and wholesale prices for each product", "One stock count, never counted twice", "A dashboard for each channel, or both together"],
  },
  {
    key: "start", icon: IconRocket, title: "Starting a business",
    body: "Get the paperwork and setup done, then run the business in the same place.",
    points: ["CAC registration filed by an authorised agent", "A domain registered in your name", "A step-by-step getting-started checklist"],
  },
] as const;

function WhoItsFor() {
  return (
    <section id="who" aria-labelledby="lp-who-h" className="scroll-mt-20 bg-surface-page py-16 lg:py-24">
      <Container>
        <SectionTitle id="lp-who-h" eyebrow="Who it's for" title="Built for the way you sell" subtitle="Whether you serve shoppers, supply other businesses, do both or are just getting started." />
        <ul className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-5 md:grid-cols-2 lg:grid-cols-4">
          {AUDIENCES.map((a, i) => {
            const Icon = a.icon;
            return (
              <li key={a.key} data-audience={a.key} data-reveal style={{ ["--lp-delay" as string]: `${i * 100}ms` }} className="lp-lift flex min-w-0 flex-col rounded-2xl border border-line-card bg-surface-card p-6 shadow-card">
                <span className="flex size-11 items-center justify-center rounded-md bg-surface-tint-blue text-ink-brand" aria-hidden="true"><Icon className="size-6" /></span>
                <h3 className="mt-4 text-card-heading text-ink-strong">{a.title}</h3>
                <p className="mt-2 text-body-sm text-ink-muted">{a.body}</p>
                <ul className="mt-4 flex flex-col gap-2">
                  {a.points.map((t) => <Check key={t}>{t}</Check>)}
                </ul>
              </li>
            );
          })}
        </ul>
      </Container>
    </section>
  );
}

// ── Features, in the app's six areas ──────────────────────────────────────

// The app's navigation (src/config/navigation.ts): Start, Source, Sell,
// Manage, Understand, Grow. TRUE claims only; where each is checked:
//   Checklist grouped by area: GET /onboarding/steps (ChecklistPage)
//   Start a Business (agent-filed CAC, domain in your name with renewal
//     reminders, statuses, quotes paid through Paystack): PR #90. NEVER a price.
//   BiSupplyNet tiers, escrow, receiving stock: PR #91, backend supplyEscrow.js
//   Channels, wholesale portal (apply/invite, hidden prices, emailed code,
//     MOQ, case pack, tiers, Paystack): PR #87, ChannelPricing.tsx
//   Wallet on hold / available, payout schedule: wallet phase, FAQ "When can I withdraw"
//   FELI sources, dates, data access, confirm first: PR #88, backend feliKnowledge.js
//   Support timeline, confirm/reopen (14 days), quiet hours: PR #86
//   Ctrl+K search: src/components/layout/CommandPalette.tsx
//   Custom store domain: Premium (backend features.js CUSTOM_DOMAIN_PLANS)
type Screen = { name: string; label: string; path: string; phone?: boolean };
type Area = { key: string; icon: typeof IconReceipt; title: string; heading: string; body: string; points: readonly string[]; screens: readonly Screen[]; cta: { label: string; path: string } };
const AREAS: readonly Area[] = [
  {
    key: "start", icon: IconRocket, title: "Start", heading: "Start right, with help when you need it",
    body: "A checklist shows your next step, and the BiManage team can help with the paperwork of a new business.",
    points: [
      "Getting-started steps grouped the same way as your menu",
      "CAC registration, filed by an authorised agent",
      "A custom domain registered in your name, with renewal reminders",
      "A clear status on every request, and a quote you pay through Paystack",
    ],
    screens: [
      { name: "launch", label: "Start a Business", path: "/start-a-business", phone: true },
      { name: "checklist", label: "Getting started", path: "/onboarding/checklist", phone: true },
    ],
    cta: { label: "See Start a Business", path: "/start-a-business" },
  },
  {
    key: "source", icon: IconTruckDelivery, title: "Source", heading: "Buy stock for less, with your money protected",
    body: "Order from verified suppliers on BiSupplyNet without leaving BiManage.",
    points: [
      "Compare verified suppliers by category, trust score and location",
      "Volume price tiers show your unit price and how many more units reach the next tier",
      "Your payment is held in escrow until you confirm delivery",
      "Receive delivered stock straight into your inventory",
    ],
    screens: [
      { name: "bisupplynet-tiers", label: "Price tiers at checkout", path: "/bisupplynet/checkout", phone: true },
      { name: "bisupplynet", label: "Find suppliers", path: "/bisupplynet/suppliers", phone: true },
    ],
    cta: { label: "Find suppliers", path: "/bisupplynet/suppliers" },
  },
  {
    key: "sell", icon: IconBuildingStore, title: "Sell", heading: "Sell retail, wholesale or both",
    body: "One catalogue and one stock record for every channel, so a sale anywhere updates the same stock.",
    points: [
      "An online store with guest checkout through Paystack and a flat delivery fee",
      "A wholesale portal: buyers apply or you invite them, and prices stay hidden until you approve them",
      "Per product wholesale prices, minimum quantities, case packs and volume tiers",
      "Orders, customers and invoices in the same place",
    ],
    screens: [
      { name: "channels", label: "Selling channels", path: "/store/channels", phone: true },
      { name: "product-tiers", label: "Wholesale tiers", path: "/store/products/p1/channels", phone: true },
      { name: "store", label: "Online store", path: "/s/adunnifashion", phone: true },
      { name: "wholesale-portal", label: "Wholesale portal", path: "/s/adunnifashion/wholesale", phone: true },
    ],
    cta: { label: "Set up your channels", path: "/store/channels" },
  },
  {
    key: "manage", icon: IconUsersGroup, title: "Manage", heading: "Keep stock, money and your team under control",
    body: "The day-to-day running of the business, on your laptop or your phone.",
    points: [
      "Stock levels, barcode lookup, low-stock alerts and a full adjustment history",
      "A wallet that shows money on hold and money you can withdraw to your bank",
      "Team roles and permissions, projects and tasks",
      "Support tickets with a timeline, and quiet hours for notifications",
    ],
    screens: [
      { name: "inventory", label: "Stock", path: "/inventory", phone: true },
      { name: "wallet", label: "Wallet", path: "/wallet", phone: true },
      { name: "orders", label: "Orders", path: "/orders", phone: true },
    ],
    cta: { label: "Track your stock", path: "/inventory" },
  },
  {
    key: "understand", icon: IconChartBar, title: "Understand", heading: "Know your numbers, and ask when you don't",
    body: "Reports for every period, and FELI to answer questions from your own records.",
    points: [
      "Revenue, stock and invoice reports for any period, with spreadsheet exports",
      "FELI shows the source and dates behind every answer",
      "You choose which areas of your data FELI can use",
      "Nothing changes until you confirm what FELI suggests",
    ],
    screens: [
      { name: "feli", label: "FELI", path: "/feli", phone: true },
      { name: "reports", label: "Reports", path: "/reports", phone: true },
    ],
    cta: { label: "Ask FELI", path: "/feli" },
  },
  {
    key: "grow", icon: IconTrendingUp, title: "Grow", heading: "Find anything fast, and grow at your pace",
    body: "Upgrade when you're ready, and get around BiManage in seconds.",
    points: [
      "Search products, customers, orders, invoices, suppliers and help with Ctrl+K",
      "Connect your own domain to your store on Premium",
      "Plan your social media posts",
      "Guides for every part of BiManage in the help centre",
    ],
    screens: [
      { name: "search", label: "Ctrl+K search", path: "/dashboard" },
    ],
    cta: { label: "See your plan options", path: "/subscription" },
  },
];

function Features() {
  const [active, setActive] = useState(0);
  const [screen, setScreen] = useState(0);
  const a = (AREAS[active] ?? AREAS[0]) as Area;
  const s = (a.screens[screen] ?? a.screens[0]) as Screen;
  const pick = (i: number) => { setActive(i); setScreen(0); };
  return (
    <section id="features" aria-labelledby="lp-features-h" className="scroll-mt-20 bg-surface-card py-16 lg:py-24">
      <Container>
        <SectionTitle id="lp-features-h" eyebrow="Everything in six areas" title="One app, organised the way a business runs" subtitle="Start, Source, Sell, Manage, Understand and Grow. Every screen below is BiManage today, shown with sample data." />
        <div role="tablist" aria-label="Areas of BiManage" className="lp-topics mt-10 flex gap-2 overflow-x-auto pb-1 md:flex-wrap md:justify-center" data-reveal>
          {AREAS.map((x, i) => {
            const Icon = x.icon;
            const on = i === active;
            return (
              <button key={x.key} type="button" role="tab" id={`lp-area-${x.key}`} aria-selected={on} aria-controls="lp-area-panel" onClick={() => pick(i)} className={cn("flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-4 text-action font-semibold transition-colors", on ? "border-brand-navy bg-brand-navy text-ink-on-brand" : "border-line-card bg-surface-page text-ink-strong hover:border-brand-navy")}>
                <Icon aria-hidden="true" className="size-5" />
                {x.title}
              </button>
            );
          })}
        </div>
        <div id="lp-area-panel" role="tabpanel" aria-labelledby={`lp-area-${a.key}`} className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start">
          <div key={a.key} className="lp-fade min-w-0">
            <h3 className="text-title-sm text-ink-strong">{a.heading}</h3>
            <p className="mt-2 text-body text-ink-muted">{a.body}</p>
            <ul className="mt-5 flex flex-col gap-3">
              {a.points.map((t) => <Check key={t}>{t}</Check>)}
            </ul>
            <p className="mt-5"><AppLink path={a.cta.path}>{a.cta.label}</AppLink></p>
          </div>
          <div className="min-w-0">
            {a.screens.length > 1 && (
              <div role="group" aria-label={`${a.title} screens`} className="mb-4 flex flex-wrap gap-2">
                {a.screens.map((x, i) => (
                  <button key={x.name} type="button" aria-pressed={i === screen} onClick={() => setScreen(i)} className={cn("min-h-11 rounded-md px-3 text-body-sm font-semibold", i === screen ? "bg-surface-tint-blue text-ink-brand ring-1 ring-brand-navy" : "text-ink-muted hover:bg-surface-page hover:text-ink-strong")}>
                    {x.label}
                  </button>
                ))}
              </div>
            )}
            <div key={s.name} className="lp-fade">
              <BrowserFrame name={s.name} path={s.path} alt={`${s.label} in BiManage.`} className={s.phone ? "hidden md:block" : undefined} />
              {s.phone && <PhoneFrame name={s.name} alt={`${s.label} in BiManage on a phone.`} className="mx-auto md:hidden" />}
            </div>
          </div>
        </div>
        <ul className="mx-auto mt-12 grid max-w-[52rem] grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2" aria-label="Helpful extras">
          <li className="flex min-w-0 items-start gap-3 rounded-xl bg-surface-tint-blue px-4 py-3 text-body-sm text-ink-strong">
            <IconSearch aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-ink-brand" />
            <span className="min-w-0"><strong className="font-semibold">Search everything with Ctrl+K.</strong> Products, customers, orders, invoices, suppliers and help articles from one box.</span>
          </li>
          <li className="flex min-w-0 items-start gap-3 rounded-xl bg-surface-tint-blue px-4 py-3 text-body-sm text-ink-strong">
            <IconListCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-ink-brand" />
            <span className="min-w-0"><strong className="font-semibold">A checklist that knows your business.</strong> Getting-started steps grouped by area, so you always know what to do next.</span>
          </li>
        </ul>
      </Container>
    </section>
  );
}

// ── How it works ──────────────────────────────────────────────────────────

const STEPS = [
  { icon: IconUserPlus, title: "Sign up", body: "Create your account and verify your email. It takes minutes." },
  { icon: IconBuildingStore, title: "Choose how you sell", body: "Pick retail, wholesale or both. You can add another channel later in Settings." },
  { icon: IconBarcode, title: "Add products and prices", body: "Add each product once, with retail prices and wholesale tiers for each channel." },
  { icon: IconWallet, title: "Sell and get paid", body: "Take orders in person and online, collect payment through Paystack and withdraw to your bank." },
];

function HowItWorks() {
  return (
    <section id="how-it-works" aria-labelledby="lp-how-h" className="scroll-mt-20 bg-surface-page py-16 lg:py-24">
      <Container>
        <SectionTitle id="lp-how-h" eyebrow="How it works" title="Up and running in four steps" />
        <ol className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-10 md:mt-14 md:grid-cols-2 md:gap-8 lg:grid-cols-4 lg:gap-6">
          {STEPS.map((s, i) => {
            const Icon = s.icon;
            return (
              <li key={s.title} data-reveal style={{ ["--lp-delay" as string]: `${i * 140}ms` }} className="relative flex flex-col items-center px-2 text-center">
                {/* A light connecting line to the next step (one row only). */}
                {i < STEPS.length - 1 && <span aria-hidden="true" className="lp-step-line absolute left-[calc(50%+3.5rem)] right-[calc(-50%+3.5rem)] top-10 hidden lg:block" />}
                <span className="relative flex size-20 items-center justify-center rounded-full bg-surface-tint-blue text-ink-brand ring-8 ring-surface-tint-blue/40">
                  <Icon aria-hidden="true" className="size-9" stroke={1.6} />
                </span>
                <span className="mt-5 text-caption font-semibold uppercase tracking-wide text-ink-brand">Step {i + 1}</span>
                <h3 className="mt-1 text-title-sm text-ink-strong">{s.title}</h3>
                <p className="mt-2 max-w-[20rem] text-body text-ink-muted">{s.body}</p>
              </li>
            );
          })}
        </ol>
        <div className="mt-12 flex flex-wrap justify-center gap-3" data-reveal>
          <AuthCtas />
        </div>
      </Container>
    </section>
  );
}

// ── Sell on BiSupplyNet ───────────────────────────────────────────────────

// "Sell on BiSupplyNet" (#sell). TRUE claims only; where each is checked:
//   Premium only: backend src/config/features.js (bisupplynetSell is Premium;
//     the free trial and Premium packages get the Premium tier, getAccess)
//   Apply form (business details, CAC number, verification document, live
//     trust score): ApplyPage in src/pages/bisupplynet/SellerPages.tsx
//   Auto-approval (trust score 70+, valid CAC, document) or review (approve,
//     reject, ask for more info): help centre "Apply to sell", adminSuppliersController
//   Escrow: backend src/utils/supplyEscrow.js (hold in wallet, release on
//     confirmation or SUPPLY_AUTO_RELEASE_DAYS=7 after delivered, admin dispute
//     resolution, unshipped paid orders refunded after 7 days, commission only
//     on what the wholesaler keeps) and the FAQ "How does escrow protect wholesale payments?"
const SELL_PATH = "/bisupplynet/sell/apply";
const SELL_BENEFITS = [
  { icon: IconShieldCheck, title: "A verified marketplace", body: "Every seller is reviewed before listing, and buyers compare verified sellers by category, reputation and location." },
  { icon: IconReceipt, title: "Orders inside BiManage", body: "Receive wholesale orders and manage listings, buyer connections and disputes in the same app you run your business with." },
  { icon: IconLock, title: "Escrow-protected payments", body: "Buyers pay before you ship, and the money is held for you until the delivery is confirmed." },
  { icon: IconWallet, title: "Payouts to your wallet", body: "Earnings land in your BiManage wallet, and you withdraw them to your bank account like any other wallet money." },
] as const;
const SELL_STEPS = [
  { title: "Create your business account", body: "Sign up, verify your email and finish onboarding." },
  { title: "Be on Premium", body: "Choose the Premium plan or a Premium package, or use your free trial." },
  { title: "Apply as a wholesaler", body: "Under BiSupplyNet, Sell, add your business details, CAC number and a verification document, and watch your trust score as you go." },
  { title: "We review your application", body: "Strong applications are approved straight away. Otherwise the BiManage team approves it, rejects it or asks you for more information, and you can follow its status in the app." },
  { title: "List products and get orders", body: "Once approved, list your wholesale products, receive orders and track your earnings." },
] as const;
const SELL_ESCROW = [
  "The buyer pays through Paystack before you ship, and BiManage holds the money. It shows as on hold in your wallet.",
  "It is released to you when the buyer confirms delivery, or automatically 7 days after you mark the order delivered if no dispute is open.",
  "If there is a dispute, the BiManage team reviews it and releases, refunds or splits the payment.",
  "Paid orders must ship within 7 days, or the buyer is refunded. BiManage's commission is taken only on the amount you keep.",
] as const;

/** "Become a supplier": straight to the application when signed in; otherwise sign up first and land on it after onboarding (pendingNext). */
function BecomeSupplierButton() {
  const signedIn = useAuth().status === "authenticated";
  return (
    <ButtonLink to={signedIn ? SELL_PATH : "/register"} size="lg" onClick={signedIn ? undefined : () => pendingNext.set(SELL_PATH)}>
      Become a supplier <IconArrowRight aria-hidden="true" className="size-5" />
    </ButtonLink>
  );
}

function SellOnBiSupplyNet() {
  return (
    <section id="sell" aria-labelledby="lp-sell-h" className="scroll-mt-20 bg-surface-card py-16 lg:py-24">
      <Container>
        <SectionTitle id="lp-sell-h" eyebrow="Sell on BiSupplyNet" title="Sell wholesale to other businesses" subtitle="For wholesalers, manufacturers and distributors who sell in bulk. Get verified, list your products and take orders from businesses buying on BiSupplyNet." />
        <ul className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-5 md:grid-cols-2 lg:grid-cols-4">
          {SELL_BENEFITS.map((b, i) => {
            const Icon = b.icon;
            return (
              <li key={b.title} data-reveal style={{ ["--lp-delay" as string]: `${i * 100}ms` }} className="rounded-2xl border border-line-card bg-surface-page p-6">
                <span className="flex size-11 items-center justify-center rounded-md bg-surface-tint-blue text-ink-brand" aria-hidden="true"><Icon className="size-6" /></span>
                <h3 className="mt-4 text-card-heading text-ink-strong">{b.title}</h3>
                <p className="mt-2 text-body-sm text-ink-muted">{b.body}</p>
              </li>
            );
          })}
        </ul>
        <div className="mt-12 grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-12">
          <div className="min-w-0" data-reveal>
            <h3 className="flex items-center gap-2 text-title-sm text-ink-strong">
              <IconBuildingWarehouse aria-hidden="true" className="size-6 shrink-0 text-ink-brand" /> How to become a supplier
            </h3>
            <ol className="mt-6 flex flex-col gap-5" aria-label="Steps to become a supplier">
              {SELL_STEPS.map((s, i) => (
                <li key={s.title} className="flex gap-4">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-tint-blue text-body font-semibold text-ink-brand" aria-hidden="true">{i + 1}</span>
                  <div className="min-w-0">
                    <p className="text-body font-semibold text-ink-strong"><span className="sr-only">Step {i + 1}: </span>{s.title}</p>
                    <p className="mt-1 text-body-sm text-ink-muted">{s.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
          <div className="flex min-w-0 flex-col gap-5" data-reveal style={{ ["--lp-delay" as string]: "120ms" }}>
            <div className="rounded-2xl bg-brand-navy p-6 text-ink-on-brand">
              <h3 className="flex items-center gap-2 text-title-sm">
                <IconShieldCheck aria-hidden="true" className="size-6 shrink-0 text-ink-on-brand-accent" /> How escrow protects you
              </h3>
              <ul className="mt-4 flex flex-col gap-3">
                {SELL_ESCROW.map((t) => <Check key={t} light>{t}</Check>)}
              </ul>
            </div>
            <div className="flex gap-3 rounded-2xl border border-line-card bg-surface-tint-warm p-5" data-testid="lp-sell-premium">
              <IconCrown aria-hidden="true" className="size-6 shrink-0 text-kpi-invoices-fg" />
              <p className="min-w-0 text-body-sm text-ink-strong">
                <span className="font-semibold">Selling needs Premium.</span> Use the Premium plan, a Premium package or your 14-day free trial. Buying on BiSupplyNet starts on Standard.
              </p>
            </div>
            <div>
              <BecomeSupplierButton />
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}

// ── Pricing (every price and plan claim comes from GET /public/plans) ─────

function PlanCompare({ plans }: { plans: PublicPlans["plans"] }) {
  const rows = FEATURE_LABELS.filter(([k]) => plans.some((p) => p.features[k]));
  if (!rows.length || plans.length < 2) return null;
  return (
    <details className="mx-auto mt-10 max-w-[56rem] rounded-2xl border border-line-card bg-surface-card shadow-card" data-reveal>
      <summary className="flex min-h-11 cursor-pointer items-center justify-center gap-2 px-5 py-3 text-action font-semibold text-ink-brand">
        Compare every feature <IconChevronDown aria-hidden="true" className="size-4" />
      </summary>
      <div className="overflow-x-auto border-t border-line-subtle">
        <table className="w-full min-w-[28rem] border-separate border-spacing-0 text-left text-body-sm">
          <caption className="sr-only">Features in each plan</caption>
          <thead>
            <tr>
              <th scope="col" className="border-b border-line-subtle px-4 py-3 font-semibold text-ink-muted">Feature</th>
              {plans.map((p) => <th key={p.id} scope="col" className="border-b border-line-subtle px-4 py-3 text-center font-semibold text-ink-strong">{p.name}</th>)}
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row" className="border-b border-line-subtle px-4 py-3 font-normal text-ink-strong">Daily use</th>
              {plans.map((p) => <td key={p.id} className="border-b border-line-subtle px-4 py-3 text-center text-ink-strong">{p.credits === "unlimited" ? "Unlimited" : `${p.credits} credits`}</td>)}
            </tr>
            {rows.map(([k, label]) => (
              <tr key={k}>
                <th scope="row" className="border-b border-line-subtle px-4 py-3 font-normal text-ink-strong">{label}</th>
                {plans.map((p) => (
                  <td key={p.id} className="border-b border-line-subtle px-4 py-3 text-center">
                    {p.features[k] === "view_only" ? <span className="text-ink-muted">View only</span> : p.features[k] ? <IconCheck aria-label="Included" className="mx-auto size-5 text-success" /> : <IconX aria-label="Not included" className="mx-auto size-4 text-ink-muted" />}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

function Pricing() {
  const { data, isLoading, error, refetch } = usePublicPlans();
  const [cycle, setCycle] = useState<"monthly" | "yearly">("monthly");
  const plans = data?.plans ?? [];
  const provisional = plans.some((p) => !p.pricesConfirmed);
  return (
    <section id="pricing" className="scroll-mt-20 bg-surface-page py-16 lg:py-24">
      <Container>
        <SectionTitle eyebrow="Plans and pricing" title="Start free, upgrade when you're ready" subtitle="Prices are in naira and come straight from our billing system." />
        <div className="mt-8 flex justify-center" data-reveal>
          <div role="radiogroup" aria-label="Billing period" className="flex rounded-md bg-surface-card p-1 shadow-card">
            {(["monthly", "yearly"] as const).map((c) => (
              <button key={c} type="button" role="radio" aria-checked={cycle === c} onClick={() => setCycle(c)} className={cn("min-h-11 rounded-sm px-5 text-action font-semibold capitalize", cycle === c ? "bg-brand-navy text-ink-on-brand" : "text-ink-muted")}>
                {c}
              </button>
            ))}
          </div>
        </div>
        {isLoading && (
          <div className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-5 md:grid-cols-3" role="status" aria-label="Loading plans">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex h-[26rem] animate-pulse flex-col gap-4 rounded-2xl border border-line-card bg-surface-card p-6">
                <div className="h-6 w-1/3 rounded-sm bg-surface-pale" />
                <div className="h-4 w-2/3 rounded-sm bg-surface-pale" />
                <div className="h-9 w-1/2 rounded-sm bg-surface-pale" />
                <div className="mt-2 flex flex-col gap-2">{[0, 1, 2, 3].map((j) => <div key={j} className="h-4 rounded-sm bg-surface-pale" />)}</div>
              </div>
            ))}
          </div>
        )}
        <ErrorNote error={error} fallback="We couldn't load the plans right now." onRetry={() => void refetch()} className="mx-auto mt-10 max-w-[32rem]" />
        {plans.length > 0 && (
          <div className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-5 md:grid-cols-3">
            {plans.map((p, i) => {
              const price = p.price[cycle];
              const featured = p.id === "standard";
              return (
                <article key={p.id} data-reveal style={{ ["--lp-delay" as string]: `${i * 100}ms` }} className={cn("lp-lift flex flex-col rounded-2xl border bg-surface-card p-6 shadow-card", featured ? "border-brand-navy" : "border-line-card")}>
                  <h3 className="text-title-sm text-ink-strong">{p.name}</h3>
                  <p className="mt-1 min-h-12 text-body-sm text-ink-muted">{p.description}</p>
                  <p className="mt-4 text-metric text-ink-brand">
                    {price ? naira(price) : "Free"}
                    {price ? <span className="text-body text-ink-muted"> /{cycle === "yearly" ? "year" : "month"}</span> : null}
                  </p>
                  <p className="mt-1 text-body-sm text-ink-secondary">{p.credits === "unlimited" ? "Unlimited use" : `${p.credits} daily credits`}</p>
                  <ul className="mt-5 flex flex-1 flex-col gap-2">
                    {FEATURE_LABELS.filter(([k]) => p.features[k]).map(([k, label]) => (
                      <li key={k} className="flex items-start gap-2 text-body-sm text-ink-strong">
                        <IconCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
                        <span>{label}{p.features[k] === "view_only" ? " (view only)" : ""}</span>
                      </li>
                    ))}
                  </ul>
                  <ButtonLink to="/register" variant={featured ? "primary" : "outlined"} fullWidth className="mt-6">
                    {price ? `Choose ${p.name}` : "Start free"}
                  </ButtonLink>
                </article>
              );
            })}
          </div>
        )}
        {provisional && <p className="mt-4 text-center text-body-sm text-ink-muted">Some prices are introductory and may change; you'll always see the price before you pay.</p>}
        {plans.length > 0 && <PlanCompare plans={plans} />}
        {data?.startupPackages && data.startupPackages.length > 0 && (
          <div className="mt-12" data-reveal>
            <h3 className="text-center text-section-title text-ink-strong">One-time startup packages</h3>
            <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-3">
              {data.startupPackages.map((s) => (
                <div key={s.id} className="rounded-xl border border-line-card bg-surface-card p-5">
                  <p className="text-card-heading text-ink-strong">{s.name}</p>
                  <p className="mt-1 text-title-sm text-ink-brand">{naira(s.amount)}{s.days ? <span className="text-body-sm text-ink-muted"> for {s.days} days</span> : null}</p>
                  {s.summary && <p className="mt-2 text-body-sm text-ink-muted">{s.summary}</p>}
                </div>
              ))}
            </div>
          </div>
        )}
      </Container>
    </section>
  );
}

// ── Trust (TRUE claims only; where each is backed) ────────────────────────
//   Paystack, verified on the server: backend src/utils/paystack.js (verify before marking paid)
//   No card details on BiManage: card entry happens on Paystack's checkout (FAQ "How do you protect my account and data?")
//   Escrow: backend src/utils/supplyEscrow.js
//   Roles and permissions: backend permission checks; src/config/navigation.ts permission keys
//   FELI data you control: backend feliKnowledge.js "What FELI Can See" (owner switches areas; no customer phone or email)
//   Uploads checked: backend src/middlewares/upload.js (type allowlist, size limits, file signature check)
//   Business isolation: every request scoped to the business on the server
//   Passwords and sessions: breached/common password block, sign-in pause after wrong attempts,
//     sign out other devices, password change emails (FAQ "How do you protect my account and data?")
const TRUST = [
  { icon: IconCreditCard, title: "Payments through Paystack", body: "Online payments are processed by Paystack, and every payment is verified on our server before an order is marked paid." },
  { icon: IconLock, title: "No card details on BiManage", body: "Card details are entered on Paystack's secure checkout, never on BiManage, so we never store them." },
  { icon: IconShieldCheck, title: "Escrow on BiSupplyNet", body: "Wholesale payments are held until the buyer confirms delivery, with a dispute process if something goes wrong." },
  { icon: IconUsersGroup, title: "Roles and permissions", body: "Give each team member only the access they need, from owner and admin to manager and staff." },
  { icon: IconSparkles, title: "You control what FELI sees", body: "Switch each data area on or off for FELI. Customer phone numbers and emails are never shared with it." },
  { icon: IconFileCheck, title: "Uploads are checked", body: "Files are checked by type, size and content before they are accepted." },
  { icon: IconBuildingStore, title: "Your data stays yours", body: "Each business sees only its own data. Every request is checked against your business on the server." },
  { icon: IconKey, title: "Stronger passwords", body: "Common and breached passwords are blocked, and sign-in pauses after repeated wrong attempts." },
  { icon: IconDevices, title: "Session control", body: "Sign out of all other devices from your security settings, and get an email whenever your password changes." },
];

function Trust() {
  return (
    <section id="trust" aria-labelledby="lp-trust-h" className="scroll-mt-20 bg-surface-card py-16 lg:py-24">
      <Container>
        <SectionTitle id="lp-trust-h" eyebrow="Security and trust" title="Built to protect your money and your data" />
        <div className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-5 md:grid-cols-2 lg:grid-cols-3">
          {TRUST.map((t, i) => {
            const Icon = t.icon;
            return (
              <div key={t.title} data-reveal style={{ ["--lp-delay" as string]: `${(i % 3) * 100}ms` }} className="flex min-w-0 gap-4 rounded-2xl border border-line-card bg-surface-page p-5">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-md bg-surface-tint-blue text-ink-brand" aria-hidden="true"><Icon className="size-6" /></span>
                <div className="min-w-0">
                  <h3 className="text-card-heading text-ink-strong">{t.title}</h3>
                  <p className="mt-1 text-body-sm text-ink-muted">{t.body}</p>
                </div>
              </div>
            );
          })}
        </div>
      </Container>
    </section>
  );
}

function Reviews() {
  const { data } = usePublicReviews({ sort: "recent" });
  const reviews = (data?.reviews ?? []).slice(0, 3);
  if (!reviews.length) return null; // Only approved, real reviews; otherwise no section.
  return (
    <section className="bg-surface-page py-16 lg:py-24">
      <Container>
        <SectionTitle eyebrow="Reviews" title="What businesses say" />
        <div className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-5 md:grid-cols-3">
          {reviews.map((r) => (
            <figure key={r._id} data-reveal className="rounded-2xl border border-line-card bg-surface-card p-6 shadow-card">
              <p className="flex gap-0.5 text-kpi-invoices-fg" aria-label={`${r.rating} out of 5`}>
                {Array.from({ length: 5 }, (_, i) => <IconStarFilled key={i} className={cn("size-4", i >= r.rating && "opacity-25")} aria-hidden="true" />)}
              </p>
              <blockquote className="mt-3">
                <p className="text-card-heading text-ink-strong">{r.headline}</p>
                <p className="mt-2 text-body-sm text-ink-muted">{r.review}</p>
              </blockquote>
              <figcaption className="mt-4 flex items-center gap-3">
                {/* The photo they uploaded in BiManage (initials if none). */}
                <Avatar name={r.reviewer?.name || r.businessName || "BiManage user"} src={r.reviewer?.avatar} />
                <span className="min-w-0">
                  <span className="block text-body-sm font-semibold text-ink-strong">{r.reviewer?.name || "BiManage user"}</span>
                  {r.businessName && <span className="block text-caption text-ink-muted">{r.businessName}</span>}
                </span>
              </figcaption>
            </figure>
          ))}
        </div>
        <p className="mt-6 text-center"><Link to="/reviews" className="inline-flex min-h-11 items-center text-action font-semibold text-ink-brand hover:underline">Read all reviews</Link></p>
      </Container>
    </section>
  );
}

// A short preview: the featured questions from the shared FAQ (faq.ts). The
// full list, topic links, search and the FAQPage structured data are on /faq.
function Faq() {
  const { data: plans } = usePublicPlans();
  const [openId, setOpenId] = useState<string | null>(null);
  return (
    <section id="faq" className="scroll-mt-20 bg-surface-card py-16 lg:py-24">
      <Container className="max-w-[50rem]">
        <SectionTitle eyebrow="FAQ" title="Questions, answered" />
        <div className="mt-10" data-reveal>
          <FaqAccordion items={FEATURED_FAQS} plans={plans} openId={openId} onToggle={(id) => setOpenId((cur) => (cur === id ? null : id))} />
        </div>
        <p className="mt-8 flex flex-col items-center gap-2">
          <ButtonLink to="/faq" variant="outlined">See all FAQs</ButtonLink>
          <Link to="/help" className="inline-flex min-h-11 items-center text-action font-semibold text-ink-brand hover:underline">Browse the help centre</Link>
        </p>
      </Container>
    </section>
  );
}

// Approved company facts only (founded June 2023; founder and CEO, co-founder and CTO).
function About() {
  return (
    <section aria-labelledby="lp-about-h" className="bg-surface-page pt-16 lg:pt-24">
      <Container className="max-w-[50rem] text-center">
        <div data-reveal>
          <h2 id="lp-about-h" className="text-section-title text-ink-strong">About BiManage</h2>
          <p className="mt-3 text-body text-ink-muted">
            BiManage was founded in June 2023 to give growing businesses one place to sell, stock up, buy and get paid. It is built and supported by the BiManage team, led by founder and CEO Samuel Inyima and co-founder and CTO Elijah Ayanlere.
          </p>
        </div>
      </Container>
    </section>
  );
}

function FinalCta() {
  return (
    <section className="bg-surface-page py-16 lg:py-24">
      <Container>
        <div className="overflow-hidden rounded-3xl bg-gradient-brand-panel px-5 pt-10 text-center text-ink-on-brand md:px-10" data-reveal>
          <h2 className="text-title-lg md:text-page-title">Spend less time on admin, more time selling</h2>
          <p className="mx-auto mt-3 max-w-[36rem] text-body-lg text-ink-on-brand-muted">Start free or try every feature for 14 days. Set up in minutes, on your phone or your laptop.</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <AuthCtas />
          </div>
          {/* Figma collage (stock photos). */}
          <div className="mt-10 flex justify-center gap-3" aria-hidden="true">
            {collage.slice(0, 7).map((src, i) => (
              <img key={src} src={src} alt="" width={135} height={140} loading="lazy" decoding="async" className={cn("h-28 w-24 shrink-0 rounded-md object-cover md:h-36 md:w-32", i % 2 ? "translate-y-6" : "translate-y-2", i > 2 && "hidden md:block", i > 4 && "md:hidden lg:block")} />
            ))}
          </div>
        </div>
      </Container>
    </section>
  );
}

export default function LandingPage() {
  const root = useRef<HTMLDivElement>(null);
  useReveal(root);
  return (
    <PublicLayout rootRef={root}>
      <Hero />
      <DashboardPreview />
      <RealNumbers />
      <WhoItsFor />
      <Features />
      <HowItWorks />
      <SellOnBiSupplyNet />
      <Pricing />
      <Trust />
      <Reviews />
      <Faq />
      <About />
      <FinalCta />
    </PublicLayout>
  );
}
