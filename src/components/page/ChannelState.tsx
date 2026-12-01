import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/cn";

// Figma 26 Nov "Empty and error states": a small uppercase tag, a title, a
// plain-language line and one clear next step ("Add products to wholesale →").

export type ChannelStateTone = "grey" | "gold" | "violet" | "red" | "green" | "blue";

const TAG: Record<ChannelStateTone, string> = {
  grey: "bg-surface-pale text-ink-muted",
  gold: "bg-surface-tint-gold text-accent-gold",
  violet: "bg-surface-tint-violet text-accent-lavender",
  red: "bg-danger-bg text-danger",
  green: "bg-success-bg text-success-ink",
  blue: "bg-surface-tint-blue text-ink-brand",
};

export function ChannelState({
  tag,
  tone,
  title,
  children,
  action,
  role,
  className,
  headingLevel = 2,
}: {
  tag: string;
  tone: ChannelStateTone;
  title: string;
  children: ReactNode;
  /** A link ({ to, label }) or any node (a button). */
  action?: { to: string; label: string } | ReactNode;
  role?: "alert" | "status";
  className?: string;
  headingLevel?: 2 | 3;
}) {
  const H = headingLevel === 2 ? "h2" : "h3";
  const link = action && typeof action === "object" && "to" in (action as object) ? (action as { to: string; label: string }) : null;
  return (
    <section role={role} className={cn("flex min-w-0 flex-col gap-3 rounded-lg border border-line-card bg-surface-pale p-5", className)}>
      <span className={cn("inline-flex w-fit items-center rounded-full px-3 py-1 text-[10px] font-medium uppercase tracking-[0.02em]", TAG[tone])}>{tag}</span>
      <H className="text-body-lg font-semibold text-ink-strong">{title}</H>
      <div className="text-body-sm text-ink-muted">{children}</div>
      {link ? (
        <Link to={link.to} className="mt-1 inline-flex min-h-11 w-fit items-center text-body-sm font-semibold text-ink-brand hover:underline">
          {link.label} →
        </Link>
      ) : (
        (action as ReactNode)
      )}
    </section>
  );
}
