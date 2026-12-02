import { useId, useState, type ReactNode } from "react";
import { IconCheck, IconChevronDown, IconCircleHalf2, IconMinus } from "@tabler/icons-react";
import { naira } from "@/lib/format";
import { cn } from "@/lib/cn";
import type { PackageDetails, PackageFeatureItem } from "@/lib/packages";

// Startup package cards and the "Compare all features" table, shared by the
// landing page, the onboarding package choice and Subscription → Packages.
// Every feature, label and area comes from the API (lib/packages.ts); this
// file only lays them out.

const isDesktop = () => typeof window !== "undefined" && Boolean(window.matchMedia?.("(min-width: 768px)").matches);

/** Tick (included), dash (not included) or the words for "partly". */
export function FeatureMark({ value, className }: { value: PackageFeatureItem["value"]; className?: string }) {
  if (value === true)
    return (
      <span className={cn("inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-success-bg text-success", className)}>
        <IconCheck aria-hidden="true" className="size-3.5" stroke={3} />
        <span className="sr-only">Included</span>
      </span>
    );
  if (value === false)
    return (
      <span className={cn("inline-flex size-5 shrink-0 items-center justify-center text-ink-muted", className)}>
        <IconMinus aria-hidden="true" className="size-4" />
        <span className="sr-only">Not included</span>
      </span>
    );
  return <span className={cn("text-body-sm text-ink-secondary", className)}>{value}</span>;
}

/** Partly included: the words for how much sit next to it. */
function PartialMark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex size-5 shrink-0 items-center justify-center text-ink-brand", className)}>
      <IconCircleHalf2 aria-hidden="true" className="size-4" />
      <span className="sr-only">Partly included:</span>
    </span>
  );
}

/** The after-30-days line, from the server's rule. */
function AfterDays({ pkg }: { pkg: PackageDetails }) {
  const after = pkg.afterExpiry;
  if (!after) return null;
  return (
    <div className="mt-4 rounded-lg bg-surface-pale px-3 py-3">
      <p className="text-caption font-semibold uppercase text-ink-brand">After {pkg.days ?? 30} days</p>
      <p className="mt-1 text-body-sm text-ink-strong">{after.summary}</p>
    </div>
  );
}

function FeatureGroups({ pkg }: { pkg: PackageDetails }) {
  return (
    <div className="flex flex-col gap-4">
      {(pkg.includes ?? []).map((g) => (
        <div key={g.area}>
          <p className="border-b border-line-subtle pb-1 text-caption font-semibold uppercase text-ink-muted">{g.area}</p>
          <ul className="mt-2 flex flex-col gap-2">
            {g.items.map((i) => (
              <li key={i.key} className={cn("flex items-start gap-2 text-body-sm", i.value === false ? "text-ink-muted" : "text-ink-strong")}>
                {typeof i.value === "string" ? <PartialMark className="mt-0.5" /> : <FeatureMark value={i.value} className="mt-0.5" />}
                <span className="min-w-0">
                  {i.label}
                  {typeof i.value === "string" && <span className="block text-body-sm text-ink-secondary">{i.value}</span>}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {pkg.oneTime && pkg.oneTime.length > 0 && (
        <div>
          <p className="border-b border-line-subtle pb-1 text-caption font-semibold uppercase text-ink-muted">One-time, included</p>
          <ul className="mt-2 flex flex-col gap-2">
            {pkg.oneTime.map((o) => (
              <li key={o.key ?? o.label} className="flex items-start gap-2 text-body-sm text-ink-strong">
                <FeatureMark value className="mt-0.5" />
                <span>
                  {o.label}
                  {o.detail && <span className="block text-ink-secondary">{o.detail}</span>}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** "What's included": collapsed on phones, open from md up. */
export function PackageIncludes({ pkg, defaultOpen }: { pkg: PackageDetails; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(() => defaultOpen ?? isDesktop());
  const id = useId();
  if (!pkg.includes?.length) {
    return (
      <div className="mt-4">
        {pkg.summary && <p className="text-body-sm text-ink-strong">{pkg.summary}</p>}
        <p className="mt-1 text-body-sm text-ink-muted">The full feature list isn't available right now. Please check again shortly.</p>
      </div>
    );
  }
  return (
    <div className="mt-4 flex flex-1 flex-col">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-11 w-full items-center justify-between gap-2 border-b border-line-card text-left text-action font-semibold text-ink-brand"
      >
        What's included
        <IconChevronDown aria-hidden="true" className={cn("size-4 shrink-0 transition-transform", open && "rotate-180")} />
      </button>
      <div id={id} hidden={!open} className="pt-3">
        <FeatureGroups pkg={pkg} />
      </div>
      <AfterDays pkg={pkg} />
    </div>
  );
}

type Heading = "h2" | "h3" | "h4";

/** Name, price, "for 30 days", then the feature list and an optional action. */
export function PackageCard({ pkg, heading: H = "h3", action, defaultOpen }: { pkg: PackageDetails; heading?: Heading; action?: ReactNode; defaultOpen?: boolean }) {
  return (
    <section aria-label={`${pkg.name} package`} className="flex min-w-0 flex-col rounded-2xl border border-line-card bg-surface-card p-5 shadow-card">
      <H className="text-title-sm text-ink-strong">{pkg.name}</H>
      <p className="mt-2 text-title-md text-ink-brand">
        {naira(pkg.amount)}
        <span className="text-body-sm font-normal text-ink-muted"> once, for {pkg.days ?? 30} days</span>
      </p>
      {pkg.tagline && <p className="mt-1 text-body-sm text-ink-muted">{pkg.tagline}</p>}
      <PackageIncludes pkg={pkg} defaultOpen={defaultOpen} />
      {action && <div className="mt-5">{action}</div>}
    </section>
  );
}

/** Every package side by side. Scrolls inside its own box on phones; the feature column stays put. */
export function PackageCompareTable({ packages, heading: H = "h3", className }: { packages: PackageDetails[]; heading?: Heading; className?: string }) {
  const first = packages.find((p) => p.includes?.length);
  if (!first || packages.length < 2) return null;
  const valueOf = (p: PackageDetails, key: string) => p.includes?.flatMap((g) => g.items).find((i) => i.key === key)?.value ?? false;
  const cell = "border-b border-line-subtle px-3 py-3 align-top";
  const stickyCol = "sticky left-0 z-[1] bg-surface-card";
  return (
    <div className={cn("min-w-0 max-w-full rounded-2xl border border-line-card bg-surface-card shadow-card", className)}>
      <H className="px-4 pt-4 text-card-heading text-ink-strong md:px-5">Compare all features</H>
      {/* relative: the cells' screen-reader text stays inside this scroll box, so the page never scrolls sideways */}
      <div className="relative mt-3 max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label="Compare all features (scrolls sideways)">
        <table className="w-full min-w-[34rem] border-separate border-spacing-0 text-left text-body-sm">
          <caption className="sr-only">Features in each startup package</caption>
          <thead>
            <tr>
              <th scope="col" className={cn(cell, stickyCol, "w-[40%] font-semibold text-ink-muted")}>Feature</th>
              {packages.map((p) => (
                <th key={p.id} scope="col" className={cn(cell, "text-center font-semibold text-ink-strong")}>
                  {p.name}
                  <span className="block font-normal text-ink-muted">{naira(p.amount)}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(first.includes ?? []).map((g) => [
              <tr key={`area-${g.area}`}>
                <th scope="colgroup" colSpan={packages.length + 1} className="bg-surface-pale px-3 py-2 text-caption font-semibold uppercase text-ink-brand">
                  <span className="sticky left-3">{g.area}</span>
                </th>
              </tr>,
              ...g.items.map((i) => (
                <tr key={i.key}>
                  <th scope="row" className={cn(cell, stickyCol, "font-normal text-ink-strong")}>{i.label}</th>
                  {packages.map((p) => (
                    <td key={p.id} className={cn(cell, "text-center")}>
                      <FeatureMark value={valueOf(p, i.key)} />
                    </td>
                  ))}
                </tr>
              )),
            ])}
            {packages.some((p) => p.afterExpiry) && (
              <tr>
                <th scope="row" className={cn(cell, stickyCol, "font-normal text-ink-strong")}>After {first.days ?? 30} days</th>
                {packages.map((p) => (
                  <td key={p.id} className={cn(cell, "text-center text-ink-secondary")}>
                    {p.afterExpiry ? `Moves to ${p.afterExpiry.planName}` : "–"}
                  </td>
                ))}
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {first.afterExpiry && <p className="px-4 py-3 text-body-sm text-ink-muted md:px-5">{first.afterExpiry.summary}</p>}
    </div>
  );
}

/** Cards in a grid, then the comparison table. */
export function StartupPackageGrid({ packages, heading, action, defaultOpen }: { packages: PackageDetails[]; heading?: Heading; action?: (p: PackageDetails) => ReactNode; defaultOpen?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-3">
        {packages.map((p) => (
          <PackageCard key={p.id} pkg={p} heading={heading} action={action?.(p)} defaultOpen={defaultOpen} />
        ))}
      </div>
      <PackageCompareTable packages={packages} heading={heading} />
    </div>
  );
}
