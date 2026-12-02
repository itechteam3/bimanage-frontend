import { useEffect, useState } from "react";
import { IconBellRinging, IconCheck } from "@tabler/icons-react";
import { Button, Spinner } from "@/components/ui";
import { Panel } from "@/components/page/Blocks";
import { ComingSoonCards, ComingSoonHeader, ComingSoonHero, type ExpectCard } from "@/components/page/ComingSoon";
import { ErrorNote } from "@/components/feedback/ErrorNote";
import { SOCIAL_CHANNELS, longDate, useJoinWaitlist, useLeaveWaitlist, useSocialWaitlist } from "@/lib/account/api";
import { cn } from "@/lib/cn";

// Social media automation (Figma "Future Features / Social Media Automation"):
// coming soon on every plan (decision D5). The cards are illustrative
// previews; "Notify me" joins the launch list (GET/POST/DELETE /social/waitlist).

function NotifyMe() {
  const list = useSocialWaitlist();
  const join = useJoinWaitlist();
  const leave = useLeaveWaitlist();
  const [picked, setPicked] = useState<string[]>([]);
  const data = list.data;
  useEffect(() => {
    if (data?.joined) setPicked(data.channels);
  }, [data?.joined, data?.channels]);

  if (list.isLoading) {
    return (
      <div className="flex justify-center py-6 text-ink-brand" role="status">
        <Spinner className="size-6" />
        <span className="sr-only">Loading…</span>
      </div>
    );
  }
  const channels = SOCIAL_CHANNELS.filter(([k]) => !data?.availableChannels || data.availableChannels.includes(k));
  const toggle = (k: string) => setPicked((p) => (p.includes(k) ? p.filter((x) => x !== k) : [...p, k]));

  return (
    <div className="flex flex-col gap-4">
      {data?.joined ? (
        <p role="status" className="flex flex-wrap items-center gap-2 text-body-lg text-ink-strong">
          <IconCheck aria-hidden="true" className="size-5 text-success" />
          You're on the list. We'll email you when social media automation is ready.
          {data.joinedAt && <span className="text-body-sm text-ink-muted">Joined {longDate(data.joinedAt)}.</span>}
        </p>
      ) : (
        <p className="text-body-sm text-ink-secondary">Get an email the day social media automation opens. Tell us which channels you use, if you like.</p>
      )}
      <fieldset>
        <legend className="text-field-label uppercase text-ink-secondary">Channels you use (optional)</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {channels.map(([k, l]) => (
            <label key={k} className={cn("flex items-center gap-2 rounded-full border px-3 py-1.5 text-body-sm", picked.includes(k) ? "border-brand-navy bg-surface-tint-blue text-ink-brand" : "border-line-default text-ink-strong")}>
              <input type="checkbox" className="size-4 accent-[var(--color-brand-navy)]" checked={picked.includes(k)} onChange={() => toggle(k)} />
              {l}
            </label>
          ))}
        </div>
      </fieldset>
      <ErrorNote error={join.error ?? leave.error ?? list.error} fallback="We couldn't update your place on the list. Please try again." />
      <div className="flex flex-wrap gap-3">
        <Button size="md" loading={join.isPending} loadingText="Saving…" onClick={() => join.mutate(picked)}>
          <IconBellRinging aria-hidden="true" className="size-icon" /> {data?.joined ? "Update my channels" : "Notify me"}
        </Button>
        {data?.joined && (
          <Button size="md" variant="secondary" loading={leave.isPending} loadingText="Leaving…" onClick={() => leave.mutate()}>
            Leave the list
          </Button>
        )}
      </div>
    </div>
  );
}

const DAYS: Array<[string, string]> = [
  ["Mon", "1"],
  ["Tue", "2"],
  ["Wed", "1"],
  ["Thu", "1"],
  ["Fri", "1"],
];

function CalendarPreview() {
  return (
    <div className="rounded-xl border border-line-card bg-surface-card p-3">
      <p className="text-caption uppercase text-ink-muted">
        <span className="font-semibold text-ink-brand">Content calendar</span> &nbsp;This week
      </p>
      <ul className="mt-2 grid grid-cols-5 gap-1.5">
        {DAYS.map(([d, n]) => (
          <li key={d} className={d === "Tue" ? "rounded-md bg-surface-tint-blue p-1.5 text-caption text-ink-brand" : "rounded-md bg-surface-pale p-1.5 text-caption text-ink-strong"}>
            <span className="block uppercase text-ink-muted">{d}</span>
            {n}
          </li>
        ))}
      </ul>
      <div className="mt-2 flex items-start justify-between gap-2 rounded-md bg-surface-pale p-2 text-caption">
        <span className="min-w-0">
          <span className="block text-ink-strong">Product spotlight</span>
          <span className="text-ink-muted">Instagram • 10:30 AM</span>
        </span>
        <span className="shrink-0 font-semibold uppercase text-success-ink">Scheduled</span>
      </div>
    </div>
  );
}

const CARDS: ExpectCard[] = [
  {
    title: "Content calendar",
    body: "Plan upcoming posts and keep campaigns organised.",
    preview: { label: "Weekly content plan", rows: [["Mon • Product story", "Draft"], ["Wed • Customer tip", "Review"], ["Fri • Brand update", "Planned"]] },
  },
  {
    title: "Publishing workflow",
    body: "Prepare content and manage scheduled publishing across supported channels.",
    preview: { label: "Publishing queue", rows: [["Instagram • 10:30", "Planned"], ["Facebook • 14:00", "Review"], ["LinkedIn • 16:00", "Draft"]] },
  },
  {
    title: "Performance insights",
    body: "Review engagement and content results across connected accounts.",
    preview: { label: "Content performance", rows: [["Reach", "Example"], ["Engagement", "Example"], ["Top post", "Product story"]] },
  },
];

export function SocialPage() {
  return (
    <div className="flex flex-col gap-6">
      <ComingSoonHeader title="Social media automation" intro="A future set of tools for planning and managing social content." />
      <ComingSoonHero title="Plan your brand's social activity in one place." preview={<CalendarPreview />}>
        A future workspace for organising content, planning publishing schedules and reviewing social performance. Channel connections and publishing will be introduced only when available.
      </ComingSoonHero>
      <ComingSoonCards heading="What to expect" cards={CARDS} />
      <Panel title="Notify me">
        <NotifyMe />
      </Panel>
      <p className="text-body-sm text-ink-muted">Advanced social automation is planned for a later release. Every plan can join the list.</p>
    </div>
  );
}
