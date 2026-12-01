import { ComingSoonCards, ComingSoonHeader, ComingSoonHero, type ExpectCard } from "@/components/page/ComingSoon";

// Future features (Figma "Future Features / Future features"): a static
// coming-soon hub under More, linking to the planned experiences that already
// have their own page. No release dates: timing is announced when confirmed.

const AREAS: Array<[string, string]> = [
  ["Source", "Manufacturers"],
  ["Market", "Social tools"],
  ["Grow", "More features"],
];

function RoadmapPreview() {
  return (
    <div className="rounded-xl bg-surface-pale p-3">
      <p className="text-caption font-semibold uppercase text-ink-brand">BiManage • What's next</p>
      <ul className="mt-2 grid grid-cols-3 gap-1.5">
        {AREAS.map(([area, name]) => (
          <li key={area} className="flex min-h-24 min-w-0 flex-col gap-1 rounded-md bg-surface-card p-2 text-caption">
            <span className="uppercase text-ink-brand">{area}</span>
            <span className="text-ink-strong">{name}</span>
            <span className="uppercase text-ink-muted">Planned</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const CARDS: ExpectCard[] = [
  {
    title: "International Manufacturer Hub",
    body: "Discover manufacturers and explore new sourcing opportunities.",
    preview: { label: "Manufacturer hub", rows: [["Discover suppliers", "Profiles"], ["Compare product ranges", "Catalogue"]] },
    to: "/source/international",
  },
  {
    title: "Social media automation",
    body: "Plan content and manage your social publishing workflow.",
    preview: { label: "Social workspace", rows: [["Plan upcoming posts", "Calendar"], ["Review publishing", "Queue"]] },
    to: "/social",
  },
  {
    title: "More experiences ahead",
    body: "Additional tools will be introduced as BiManage grows.",
    preview: { label: "Future roadmap", rows: [["More business tools", "Planned"], ["New capabilities", "Upcoming"]] },
  },
];

export function FutureFeaturesPage() {
  return (
    <div className="flex flex-col gap-6">
      <ComingSoonHeader title="Future features" intro="New experiences are planned to help you source, market and grow your business." />
      <ComingSoonHero title="More ways to start, source, sell and grow." preview={<RoadmapPreview />}>
        Explore upcoming BiManage experiences, from global manufacturer discovery to smarter social media planning.
      </ComingSoonHero>
      <ComingSoonCards heading="Upcoming experiences" cards={CARDS} />
      <p className="text-body-sm text-ink-muted">Feature availability and release timing will be announced as plans are confirmed.</p>
    </div>
  );
}
