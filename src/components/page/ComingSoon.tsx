import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/cn";

// Shared pieces of the Figma "Future Features" coming-soon pages
// (Future features, Social media automation, International Manufacturer Hub):
// a pill, a hero card with an illustrative preview, and "What to expect" cards.
// Previews are illustrations, never real data; they're hidden from screen readers.

export function ComingSoonPill({ children = "Coming soon", className }: { children?: ReactNode; className?: string }) {
  return <span className={cn("inline-flex w-fit rounded-full bg-surface-tint-blue px-3 py-1 text-caption font-semibold uppercase text-ink-brand", className)}>{children}</span>;
}

/** Page heading row: title, one line under it, and the "Coming soon" pill. */
export function ComingSoonHeader({ title, intro }: { title: string; intro: string }) {
  return (
    <div className="flex flex-col-reverse gap-3 md:flex-row md:items-start md:justify-between">
      <div className="flex min-w-0 flex-col gap-2">
        <h1 className="text-title-lg text-ink-strong lg:text-page-title">{title}</h1>
        <p className="text-body-lg text-ink-muted">{intro}</p>
      </div>
      <ComingSoonPill className="shrink-0" />
    </div>
  );
}

/** "More is on the way" hero: copy beside (desktop) or under (phone) a preview. */
export function ComingSoonHero({ title, children, preview }: { title: string; children: ReactNode; preview: ReactNode }) {
  return (
    <section className="grid grid-cols-[minmax(0,1fr)] items-center gap-6 rounded-2xl border border-line-card bg-surface-card p-5 shadow-card lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:p-8">
      <div className="order-2 flex min-w-0 flex-col gap-3 lg:order-1">
        <ComingSoonPill>More is on the way</ComingSoonPill>
        <h2 className="text-title-lg text-ink-strong">{title}</h2>
        <div className="text-body-lg text-ink-muted">{children}</div>
      </div>
      <div className="order-1 min-w-0 lg:order-2" aria-hidden="true">
        {preview}
      </div>
    </section>
  );
}

/** Small illustrative list: "MON • Product story ... Draft". */
export function PreviewList({ label, rows }: { label: string; rows: Array<[string, string]> }) {
  return (
    <div className="rounded-xl bg-surface-pale p-3" aria-hidden="true">
      <p className="text-caption font-semibold uppercase text-ink-brand">{label}</p>
      <p className="text-caption uppercase text-ink-muted">Illustrative preview</p>
      <ul className="mt-2 flex flex-col gap-1.5">
        {rows.map(([left, right]) => (
          <li key={left} className="flex items-center justify-between gap-3 rounded-md bg-surface-card px-2.5 py-1.5 text-caption">
            <span className="min-w-0 truncate text-ink-strong">{left}</span>
            <span className="shrink-0 text-ink-brand">{right}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export interface ExpectCard {
  title: string;
  body: string;
  preview: { label: string; rows: Array<[string, string]> };
  /** Opens the feature's own page. */
  to?: string;
}

/** "What to expect" / "Upcoming experiences": three cards with a preview each. */
export function ComingSoonCards({ heading, cards }: { heading: string; cards: ExpectCard[] }) {
  const id = heading.toLowerCase().replace(/[^a-z]+/g, "-");
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4">
      <h2 id={id} className="text-caption font-semibold uppercase text-ink-muted">
        {heading}
      </h2>
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2 lg:grid-cols-3">
        {cards.map((c) => (
          <li key={c.title} className="flex min-w-0 flex-col gap-3 rounded-2xl border border-line-card bg-surface-card p-5 shadow-card">
            <PreviewList label={c.preview.label} rows={c.preview.rows} />
            <ComingSoonPill />
            <h3 className="text-title-sm text-ink-strong">{c.title}</h3>
            <p className="text-body-sm text-ink-muted">{c.body}</p>
            {c.to && (
              <Link to={c.to} className="mt-auto inline-flex min-h-11 items-center text-body-sm font-semibold text-ink-brand hover:underline" aria-label={`Learn more about ${c.title}`}>
                Learn more
              </Link>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
