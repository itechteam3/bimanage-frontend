import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { IconHeadset, IconHistory, IconLock, IconShieldCheck } from "@tabler/icons-react";
import { Button, ButtonLink, EmptyState, ListSkeleton, SelectInput, Status, type StatusTone } from "@/components/ui";
import { IntroCard, PageTitle, Panel, TipList } from "@/components/page/Blocks";
import { ErrorNote } from "@/components/feedback/ErrorNote";
import { useUrlState } from "@/lib/nav/useUrlState";
import { cn } from "@/lib/cn";
import { safeLink } from "@/lib/notifications/api";
import { lagosTime, useFeliAudit, useFeliDataAccess, useSaveFeliDataAccess, type FeliAuditEntry, type FeliDataAccessArea } from "@/lib/feli/api";

// FELI: "What FELI can see" (Figma data-access-and-permissions) and the
// action history (Figma action-confirmation-and-audit). Backend #132.

function SupportCard() {
  return (
    <div className="flex flex-col gap-2 rounded-2xl bg-surface-pale p-4">
      <h2 className="text-body-lg font-semibold text-ink-strong">Need a person instead?</h2>
      <p className="text-body-sm text-ink-muted">FELI can hand you over when it can't help.</p>
      <ButtonLink to="/support" size="md">
        <IconHeadset aria-hidden="true" className="size-4" /> Open support
      </ButtonLink>
    </div>
  );
}

// ── What FELI can see ────────────────────────────────────────────────────

function areaStatus(a: FeliDataAccessArea): { label: string; tone: StatusTone } {
  if (!a.allowedForYou) return { label: "Not in your role", tone: "neutral" };
  if (!a.enabled) return { label: "Off", tone: "warning" };
  return { label: "FELI can use this", tone: "success" };
}

export function FeliDataAccessPage() {
  const access = useFeliDataAccess();
  const save = useSaveFeliDataAccess();
  const [draft, setDraft] = useState<Record<string, boolean> | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  useEffect(() => {
    if (access.data && !draft) setDraft(Object.fromEntries(access.data.areas.map((a) => [a.key, a.enabled])));
  }, [access.data, draft]);

  const data = access.data;
  const changes = data && draft ? Object.fromEntries(data.areas.filter((a) => draft[a.key] !== a.enabled).map((a) => [a.key, draft[a.key]!])) : {};
  const dirty = Object.keys(changes).length > 0;

  return (
    <div className="flex flex-col gap-6">
      <PageTitle actions={<ButtonLink to="/feli" size="md" variant="outlined">Back to FELI</ButtonLink>}>What FELI can see</PageTitle>
      <IntroCard eyebrow="FELI · Data access and permissions" title="FELI answers from your real business records.">
        Choose which areas FELI may use. FELI never sees more than the person asking could open themselves.
      </IntroCard>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Panel title="Data areas" subtitle={data?.canEdit ? "Switch an area off and FELI stops using it for everyone in your business." : "Only the business owner can change these. This is what FELI can use when you ask."}>
          {access.isLoading || (data && !draft) ? (
            <ListSkeleton label="Loading FELI's data settings…" />
          ) : access.error || !data || !draft ? (
            <ErrorNote error={access.error} fallback="We couldn't load FELI's data settings. Please try again." onRetry={() => void access.refetch()} />
          ) : (
            <form
              className="flex flex-col gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                setSaved(null);
                if (dirty) save.mutate(changes, { onSuccess: (r) => (setSaved(r.message), setDraft(Object.fromEntries(r.areas.map((a) => [a.key, a.enabled])))) });
              }}
            >
              <ul className="divide-y divide-line-subtle" aria-label="Data areas">
                {data.areas.map((a) => {
                  const st = areaStatus({ ...a, enabled: draft[a.key] ?? a.enabled });
                  return (
                    <li key={a.key} className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 py-3">
                      <div className="min-w-0 flex-1 basis-60">
                        <p className="font-semibold text-ink-strong">{a.label}</p>
                        <p className="text-body-sm text-ink-muted">{a.description}</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <Status tone={st.tone}>{st.label}</Status>
                        {data.canEdit && (
                          <label className="inline-flex size-11 items-center justify-center">
                            <input
                              type="checkbox"
                              role="switch"
                              className="size-5 accent-[var(--color-brand-navy)]"
                              checked={draft[a.key] ?? a.enabled}
                              aria-checked={draft[a.key] ?? a.enabled}
                              aria-label={`Let FELI use ${a.label}`}
                              onChange={(e) => {
                                setSaved(null);
                                setDraft((d) => ({ ...(d ?? {}), [a.key]: e.target.checked }));
                              }}
                            />
                          </label>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
              <p className="flex items-start gap-2 rounded-md bg-success-bg px-3 py-2 text-body-sm text-success-ink">
                <IconLock aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                Customer phone numbers and emails are never shared with FELI.
              </p>
              {data.canEdit && (
                <div className="flex flex-wrap items-center gap-3">
                  <Button type="submit" loading={save.isPending} disabled={!dirty}>
                    Save data settings
                  </Button>
                  {saved && !dirty && (
                    <p role="status" className="text-body-sm text-success">
                      {saved}
                    </p>
                  )}
                </div>
              )}
              <ErrorNote error={save.error} fallback="We couldn't save FELI's data settings. Please try again." />
              {data.updatedAt && <p className="text-caption text-ink-muted">Last changed {lagosTime(data.updatedAt)}.</p>}
            </form>
          )}
        </Panel>
        <div className="flex min-w-0 flex-col gap-5">
          <TipList
            title="Access controls"
            tips={[
              { title: "Role-based access", body: "FELI follows each person's role and module permissions." },
              { title: "Restricted records", body: "Sensitive records stay hidden unless access is permitted." },
              { title: "Sources on every answer", body: "Answers built from your data show where the figures came from and the dates they cover." },
            ]}
          />
          <ButtonLink to="/feli/history" variant="outlined" size="md">
            <IconHistory aria-hidden="true" className="size-4" /> Action history
          </ButtonLink>
          <SupportCard />
        </div>
      </div>
    </div>
  );
}

// ── Action history ───────────────────────────────────────────────────────

const OUTCOMES: Record<string, { label: string; tone: StatusTone }> = {
  answered: { label: "Answered", tone: "success" },
  partial: { label: "Partly answered", tone: "warning" },
  no_access: { label: "No access", tone: "neutral" },
  no_data: { label: "No data", tone: "neutral" },
  proposed: { label: "Waiting for approval", tone: "warning" },
  not_allowed: { label: "Not allowed", tone: "neutral" },
  done: { label: "Done", tone: "success" },
  failed: { label: "Failed", tone: "danger" },
  cancelled: { label: "Cancelled", tone: "neutral" },
  expired: { label: "Expired", tone: "neutral" },
};
const outcomeOf = (o: string) => OUTCOMES[o] ?? { label: o.replace(/_/g, " "), tone: "neutral" as StatusTone };

const KIND_FILTERS: Array<[string, string]> = [
  ["", "All"],
  ["data_access", "Data used"],
  ["action", "Actions"],
];

function EntryRow({ e, showWho }: { e: FeliAuditEntry; showWho: boolean }) {
  const st = outcomeOf(e.outcome);
  const link = e.result ? safeLink(e.result.link) : null;
  return (
    <li className="flex min-w-0 flex-col gap-1.5 py-3">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 font-semibold text-ink-strong">{e.kind === "action" ? (e.action?.label ?? "Action") : "Used your business data"}</p>
        <Status tone={st.tone}>{st.label}</Status>
      </div>
      {e.question && <p className="break-words text-body-sm text-ink-secondary [overflow-wrap:anywhere]">“{e.question}”</p>}
      {(e.areas?.length ?? 0) > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Data areas used">
          {e.areas!.map((a) => (
            <li key={a} className="rounded-full bg-surface-tint-blue px-2.5 py-0.5 text-caption font-semibold text-ink-brand capitalize">
              {a === "bisupplynet" ? "BiSupplyNet" : a}
            </li>
          ))}
        </ul>
      )}
      {e.reason && <p className="break-words text-body-sm text-ink-muted">{e.reason}</p>}
      <p className="text-caption text-ink-muted">
        {lagosTime(e.createdAt)}
        {showWho && e.user?.name ? ` · ${e.user.name}` : ""}
        {link && e.result ? (
          <>
            {" · "}
            <Link to={link} className="font-semibold text-ink-brand underline underline-offset-2">
              {e.result.label}
            </Link>
          </>
        ) : null}
      </p>
    </li>
  );
}

export function FeliHistoryPage() {
  const [kind, setKind] = useUrlState<string>("kind", "");
  const [outcome, setOutcome] = useUrlState<string>("outcome", "");
  const [pageStr, setPage] = useUrlState<string>("page", "1");
  const page = Math.max(1, Number(pageStr) || 1);
  const audit = useFeliAudit({ page, kind, outcome });
  const data = audit.data;

  return (
    <div className="flex flex-col gap-6">
      <PageTitle actions={<ButtonLink to="/feli" size="md" variant="outlined">Back to FELI</ButtonLink>}>FELI action history</PageTitle>
      <IntroCard eyebrow="FELI · Action confirmation and audit" title="Everything FELI looked at or did, in one place.">
        FELI asks before any change. The data it used, what it suggested and what you decided are recorded here.
      </IntroCard>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Panel title="History" subtitle={data?.scope === "business" ? "Everyone in your business." : "Your own FELI activity."}>
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-end gap-3">
              <div className="flex flex-wrap gap-2" role="group" aria-label="Show">
                {KIND_FILTERS.map(([k, label]) => (
                  <button
                    key={k || "all"}
                    type="button"
                    aria-pressed={kind === k}
                    onClick={() => (setKind(k), setPage("1"))}
                    className={cn("min-h-11 rounded-full px-4 text-body-sm font-semibold", kind === k ? "bg-surface-tint-blue text-ink-brand" : "bg-surface-pale text-ink-muted hover:text-ink-brand")}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <label className="flex min-w-0 flex-col gap-1 text-body-sm">
                <span className="text-ink-muted">Outcome</span>
                <SelectInput value={outcome} onChange={(e) => (setOutcome(e.target.value), setPage("1"))} aria-label="Outcome">
                  <option value="">Any outcome</option>
                  {Object.entries(OUTCOMES).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </SelectInput>
              </label>
            </div>
            {audit.isLoading && !data ? (
              <ListSkeleton label="Loading FELI's history…" />
            ) : audit.error && !data ? (
              <ErrorNote error={audit.error} fallback="We couldn't load FELI's action history. Please try again." onRetry={() => void audit.refetch()} />
            ) : !data?.entries.length ? (
              <EmptyState className="border-0" icon={<IconHistory className="size-7" />} title={kind || outcome ? "Nothing matches" : "No FELI activity yet"} body={kind || outcome ? "Try another filter." : "When FELI uses your data or suggests an action, it shows up here."} />
            ) : (
              <>
                <ul className="divide-y divide-line-subtle" aria-label="FELI activity">
                  {data.entries.map((e) => (
                    <EntryRow key={e.id} e={e} showWho={data.scope === "business"} />
                  ))}
                </ul>
                {data.totalPages > 1 && (
                  <div className="flex items-center justify-between gap-2">
                    <Button size="md" variant="outlined" disabled={page <= 1} onClick={() => setPage(String(page - 1))}>
                      Previous
                    </Button>
                    <span className="text-body-sm text-ink-muted">
                      Page {data.page} of {data.totalPages}
                    </span>
                    <Button size="md" variant="outlined" disabled={page >= data.totalPages} onClick={() => setPage(String(page + 1))}>
                      Next
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>
        </Panel>
        <div className="flex min-w-0 flex-col gap-5">
          <TipList
            title="Action controls"
            tips={[
              { title: "Draft only", body: "FELI prepares drafts for your review." },
              { title: "Explicit approval", body: "Nothing is sent or changed until you confirm the full details." },
              { title: "Audit history", body: "The final action and outcome are recorded." },
            ]}
          />
          <ButtonLink to="/feli/data-access" variant="outlined" size="md">
            <IconShieldCheck aria-hidden="true" className="size-4" /> What FELI can see
          </ButtonLink>
          <SupportCard />
        </div>
      </div>
    </div>
  );
}
