import { useState, type FormEvent } from "react";
import { NavLink } from "react-router-dom";
import { IconCopy, IconExternalLink, IconUserPlus } from "@tabler/icons-react";
import { Button, ButtonLink, Dialog, Field, TextArea, TextInput } from "@/components/ui";
import { ErrorNote } from "@/components/feedback/ErrorNote";
import { FlowColumns } from "@/components/page/FlowLayout";
import { ChannelState } from "@/components/page/ChannelState";
import { ApiError } from "@/lib/api/client";
import { cn } from "@/lib/cn";
import { count, shortDate } from "@/lib/format";
import type { Store } from "@/lib/store/api";
import { useChannelReadiness, usePublishWholesale, useStoreChannels, type ReadinessStep } from "@/lib/store/channels";
import { useDecideBuyer, useInviteBuyer, useWholesaleBuyers, type BuyerDecision, type BuyerStatus, type OwnerBuyer } from "@/lib/store/wholesale";
import { BarRow, Card, ChannelHeader, Pill, fieldMap } from "./StoreChannelPages";
import { Loading, WithStore, storefrontPath } from "./shared";

// Wholesale buyers and publishing (26 Nov plan, PR 20). Publishing follows
// Figma "Publishing and confirmation" (wholesale channel only: the retail
// storefront is published from the store overview). Buyers have no Figma
// frame; built in the same channel-card style.

/** Buyers · Publishing, under the store tabs. */
function WholesaleNav() {
  const link = ({ isActive }: { isActive: boolean }) => cn("flex min-h-11 items-center rounded-sm px-4 text-action font-semibold", isActive ? "bg-surface-card text-ink-brand shadow-card" : "text-ink-muted hover:text-ink-brand");
  return (
    <nav aria-label="Wholesale portal" className="flex w-fit flex-wrap gap-1 rounded-md bg-surface-pale p-1">
      <NavLink to="/store/wholesale/buyers" className={link}>
        Buyers
      </NavLink>
      <NavLink to="/store/wholesale/publish" className={link}>
        Publishing
      </NavLink>
      <NavLink to="/store/channels/wholesale" className={link}>
        Wholesale rules
      </NavLink>
    </nav>
  );
}

export const portalPath = (store: Pick<Store, "storeSlug">) => `${storefrontPath(store)}/wholesale`;
const portalUrl = (store: Pick<Store, "storeSlug">) => `${typeof window !== "undefined" ? window.location.origin : ""}${portalPath(store)}`;

// ── Buyers ────────────────────────────────────────────────────────────────

const TABS: Array<[BuyerStatus | "all", string]> = [
  ["pending", "Pending"],
  ["approved", "Approved"],
  ["invited", "Invited"],
  ["rejected", "Declined"],
  ["revoked", "Removed"],
  ["all", "All"],
];
const STATUS: Record<BuyerStatus, { label: string; tone: "gold" | "green" | "blue" | "grey" | "violet" }> = {
  pending: { label: "Pending review", tone: "gold" },
  approved: { label: "Approved", tone: "green" },
  invited: { label: "Invited", tone: "blue" },
  rejected: { label: "Declined", tone: "grey" },
  revoked: { label: "Access removed", tone: "violet" },
};
const EMPTY: Record<BuyerStatus | "all", { title: string; body: string }> = {
  pending: { title: "No applications waiting", body: "When a business applies on your wholesale portal, it shows up here for you to approve or decline." },
  approved: { title: "No approved buyers yet", body: "Approve an application or invite a buyer. Approved buyers can sign in and see your wholesale prices." },
  invited: { title: "No open invitations", body: "Invited buyers move to Approved the first time they sign in." },
  rejected: { title: "No declined requests", body: "Requests you decline are kept here, so you can approve them later if things change." },
  revoked: { title: "No removed buyers", body: "Buyers whose access you remove are kept here, and you can approve them again." },
  all: { title: "No wholesale buyers yet", body: "Share your wholesale portal link with business customers, or invite them by email." },
};

export function WholesaleBuyersPage() {
  return <WithStore>{(store) => <Buyers store={store} />}</WithStore>;
}

function Buyers({ store }: { store: Store }) {
  const [tab, setTab] = useState<BuyerStatus | "all">("pending");
  const q = useWholesaleBuyers(tab);
  const channels = useStoreChannels();
  const w = channels.data?.channels.wholesale;
  const [inviting, setInviting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const counts = q.data?.counts;
  const list = q.data?.buyers ?? [];

  return (
    <div className="flex flex-col gap-6">
      <ChannelHeader title="Wholesale buyers" lead="Approve the businesses that can see your wholesale prices, invite buyers, and remove access when you need to." />
      <WholesaleNav />
      <FlowColumns
        main={
          <Card title="Buyer access" subtitle="Only approved buyers can sign in, see wholesale prices and order.">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div role="tablist" aria-label="Buyer status" className="-mx-1 flex flex-wrap gap-1">
                {TABS.map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={tab === key}
                    onClick={() => {
                      setTab(key);
                      setNotice(null);
                    }}
                    className={cn("flex min-h-11 items-center gap-1 rounded-full px-3 text-body-sm font-semibold", tab === key ? "bg-brand-navy text-ink-on-brand" : "bg-surface-pale text-ink-muted hover:text-ink-brand")}
                  >
                    {label}
                    {counts && key !== "all" ? <span className="text-caption">({count(counts[key])})</span> : null}
                  </button>
                ))}
              </div>
              <Button size="md" variant="tonal" onClick={() => setInviting(true)} className="shrink-0">
                <IconUserPlus aria-hidden="true" className="size-4" /> Invite buyer
              </Button>
            </div>
            {notice && (
              <p role="status" className="rounded-md bg-success-bg px-4 py-3 text-body-sm text-success-ink">
                {notice}
              </p>
            )}
            {q.isLoading ? (
              <Loading label="Loading buyers…" />
            ) : q.error ? (
              <ErrorNote error={q.error} fallback="We couldn't load your wholesale buyers. Please try again." onRetry={() => void q.refetch()} />
            ) : list.length === 0 ? (
              <ChannelState tag={tab === "pending" ? "Pending review" : "Buyers"} tone={tab === "pending" ? "gold" : "grey"} title={EMPTY[tab].title} headingLevel={3}>
                {EMPTY[tab].body}
              </ChannelState>
            ) : (
              <ul className="flex flex-col gap-3">
                {list.map((b) => (
                  <BuyerRow key={b.id} buyer={b} onDone={setNotice} />
                ))}
              </ul>
            )}
          </Card>
        }
        side={
          <Card title="How buyer access works">
            <Pill tone={w?.published ? "green" : "grey"}>{w?.published ? "Portal live" : "Portal not published"}</Pill>
            <div className="flex flex-col gap-3">
              <BarRow tone="violet" title={w?.access === "invite" ? "Invite-only" : "Approval required"} body={w?.access === "invite" ? "Only buyers you invite can sign in." : "Businesses apply on your portal; you approve them here."} />
              <BarRow tone="blue" title="Sign in by email code" body="Buyers get a 6-digit code by email. No passwords to manage." />
              <BarRow tone="green" title="Remove access any time" body="A removed buyer is signed out straight away. Their past orders stay." />
            </div>
            <div className="flex flex-col gap-2 rounded-lg bg-surface-tint-blue px-4 py-4">
              <p className="text-body-sm font-semibold text-ink-brand">Your wholesale portal</p>
              <p className="break-all text-caption text-ink-strong">{portalUrl(store)}</p>
              <CopyLink url={portalUrl(store)} />
            </div>
          </Card>
        }
      />
      <InviteDialog open={inviting} onClose={() => setInviting(false)} onDone={(m) => setNotice(m)} />
    </div>
  );
}

function CopyLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <Button size="md" variant="secondary" onClick={() => void copy()} className="self-start">
      <IconCopy aria-hidden="true" className="size-4" /> {copied ? "Link copied" : "Copy link"}
    </Button>
  );
}

function BuyerRow({ buyer: b, onDone }: { buyer: OwnerBuyer; onDone: (m: string) => void }) {
  const decide = useDecideBuyer();
  const [asking, setAsking] = useState<"reject" | "revoke" | null>(null);
  const [error, setError] = useState<unknown>(null);
  const s = STATUS[b.status];
  const can = {
    approve: ["pending", "rejected", "revoked", "invited"].includes(b.status),
    reject: ["pending", "invited"].includes(b.status),
    revoke: ["approved", "invited"].includes(b.status),
  };

  const approve = async () => {
    setError(null);
    try {
      const res = await decide.mutateAsync({ id: b.id, action: "approve" });
      onDone(res.message);
    } catch (err) {
      setError(err);
    }
  };
  const details: Array<[string, string | null]> = [
    ["Contact", b.contactName],
    ["Phone", b.phone],
    ["CAC number", b.cacNumber],
    ["Address", b.address],
  ];
  return (
    <li className="flex flex-col gap-3 rounded-lg border border-line-card bg-surface-card p-4">
      <div className="flex flex-col gap-2 md:flex-row md:items-start md:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-body-lg font-semibold text-ink-strong">{b.businessName}</p>
          <p className="break-all text-body-sm text-ink-muted">{b.email}</p>
        </div>
        <Pill tone={s.tone}>{s.label}</Pill>
      </div>
      <dl className="grid grid-cols-[minmax(0,1fr)] gap-x-6 gap-y-1 text-caption md:grid-cols-2">
        {details
          .filter(([, v]) => v)
          .map(([k, v]) => (
            <div key={k} className="flex min-w-0 gap-2">
              <dt className="shrink-0 text-ink-muted">{k}:</dt>
              <dd className="min-w-0 break-words text-ink-strong">{v}</dd>
            </div>
          ))}
        <div className="flex gap-2">
          <dt className="text-ink-muted">{b.source === "invited" ? "Invited" : "Applied"}:</dt>
          <dd className="text-ink-strong">{shortDate(b.createdAt)}</dd>
        </div>
        {b.lastSignInAt && (
          <div className="flex gap-2">
            <dt className="text-ink-muted">Last signed in:</dt>
            <dd className="text-ink-strong">{shortDate(b.lastSignInAt)}</dd>
          </div>
        )}
      </dl>
      {b.note && <p className="rounded-md bg-surface-pale px-3 py-2 text-caption text-ink-strong">&ldquo;{b.note}&rdquo;</p>}
      {b.reason && (b.status === "rejected" || b.status === "revoked") && <p className="text-caption text-ink-muted">Your note: {b.reason}</p>}
      <ErrorNote error={error} fallback="We couldn't update this buyer. Please try again." />
      <div className="flex flex-wrap gap-2">
        {can.approve && (
          <Button size="md" onClick={() => void approve()} loading={decide.isPending && decide.variables?.action === "approve"} loadingText="Approving…" aria-label={`Approve ${b.businessName}`}>
            Approve
          </Button>
        )}
        {can.reject && (
          <Button size="md" variant="secondary" onClick={() => setAsking("reject")} aria-label={`Decline ${b.businessName}`}>
            Decline
          </Button>
        )}
        {can.revoke && (
          <Button size="md" variant="secondary" onClick={() => setAsking("revoke")} aria-label={`Remove access for ${b.businessName}`}>
            Remove access
          </Button>
        )}
      </div>
      {asking && <ReasonDialog buyer={b} action={asking} onClose={() => setAsking(null)} onDone={onDone} />}
    </li>
  );
}

/** Decline or remove access, with an optional note (sent to the buyer when declining). */
function ReasonDialog({ buyer, action, onClose, onDone }: { buyer: OwnerBuyer; action: Exclude<BuyerDecision, "approve">; onClose: () => void; onDone: (m: string) => void }) {
  const decide = useDecideBuyer();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<unknown>(null);
  const reject = action === "reject";
  const go = async () => {
    setError(null);
    try {
      const res = await decide.mutateAsync({ id: buyer.id, action, reason: reason.trim() || undefined });
      onDone(res.message);
      onClose();
    } catch (err) {
      setError(err);
    }
  };
  return (
    <Dialog
      open
      onClose={onClose}
      tone={reject ? "default" : "danger"}
      title={reject ? `Decline ${buyer.businessName}?` : `Remove ${buyer.businessName}'s access?`}
      description={reject ? "They'll get an email saying you couldn't approve them right now, with your note if you add one. You can approve them later." : "They'll be signed out straight away and won't see wholesale prices. Their past orders stay. You can approve them again later."}
      actions={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant={reject ? "primary" : "destructive"} onClick={() => void go()} loading={decide.isPending} loadingText={reject ? "Declining…" : "Removing…"}>
            {reject ? "Decline request" : "Remove access"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Field label={reject ? "Note to the buyer (optional)" : "Private note (optional)"} hint={reject ? "Included in the email we send them." : "Only you and your team see this."}>
          <TextArea rows={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        <ErrorNote error={error} fallback="We couldn't update this buyer. Please try again." />
      </div>
    </Dialog>
  );
}

function InviteDialog({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: (m: string) => void }) {
  const invite = useInviteBuyer();
  const [form, setForm] = useState({ email: "", businessName: "", contactName: "" });
  const [local, setLocal] = useState<Record<string, string>>({});
  const [error, setError] = useState<unknown>(null);
  const fields = { ...fieldMap(error), ...local };
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const close = () => {
    setForm({ email: "", businessName: "", contactName: "" });
    setLocal({});
    setError(null);
    onClose();
  };
  const send = async (e?: FormEvent) => {
    e?.preventDefault();
    setError(null);
    const errs: Record<string, string> = {};
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email.trim())) errs.email = "Enter the buyer's email address.";
    if (!form.businessName.trim()) errs.businessName = "Enter the buyer's business name.";
    setLocal(errs);
    if (Object.keys(errs).length) return;
    try {
      const res = await invite.mutateAsync({ email: form.email.trim(), businessName: form.businessName.trim(), ...(form.contactName.trim() ? { contactName: form.contactName.trim() } : {}) });
      onDone(res.message);
      close();
    } catch (err) {
      setError(err);
    }
  };
  const fieldShown = Boolean(fields.email || fields.businessName);
  return (
    <Dialog
      open={open}
      onClose={close}
      title="Invite a wholesale buyer"
      description="We'll email them a link to your wholesale portal. They sign in with a code sent to this address."
      actions={
        <>
          <Button variant="secondary" onClick={close}>
            Cancel
          </Button>
          <Button onClick={() => void send()} loading={invite.isPending} loadingText="Sending…">
            Send invitation
          </Button>
        </>
      }
    >
      <form noValidate onSubmit={(e) => void send(e)} className="flex flex-col gap-4">
        <Field label="Buyer's email" required error={fields.email}>
          <TextInput type="email" inputMode="email" value={form.email} onChange={set("email")} maxLength={120} />
        </Field>
        <Field label="Business name" required error={fields.businessName}>
          <TextInput value={form.businessName} onChange={set("businessName")} maxLength={120} />
        </Field>
        <Field label="Contact name">
          <TextInput value={form.contactName} onChange={set("contactName")} maxLength={100} />
        </Field>
        {!fieldShown && <ErrorNote error={error} fallback="We couldn't send the invitation. Please try again." />}
        <button type="submit" className="hidden" tabIndex={-1} aria-hidden="true" />
      </form>
    </Dialog>
  );
}

// ── Publishing ────────────────────────────────────────────────────────────

/** Where to fix each readiness step. */
const FIX: Record<string, { to: string; label: string }> = {
  profile: { to: "/store/settings", label: "Complete store profile" },
  channel: { to: "/store/channels/wholesale", label: "Set wholesale rules" },
  products: { to: "/store/products/channels", label: "Add products to wholesale" },
};

export function WholesalePublishPage() {
  return <WithStore>{(store) => <Publish store={store} />}</WithStore>;
}

function Publish({ store }: { store: Store }) {
  const r = useChannelReadiness();
  const channels = useStoreChannels();
  const publish = usePublishWholesale();
  const [error, setError] = useState<unknown>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [confirmOff, setConfirmOff] = useState(false);
  const w = r.data?.wholesale;
  const access = channels.data?.channels.wholesale.access;

  const run = async (on: boolean) => {
    setError(null);
    setMessage(null);
    try {
      const res = await publish.mutateAsync(on);
      setMessage(res.message);
      setConfirmOff(false);
    } catch (err) {
      setError(err);
      setConfirmOff(false);
      void r.refetch();
    }
  };

  if (r.isLoading) return <Loading />;
  if (!w) return <ErrorNote error={r.error ?? true} fallback="We couldn't check your wholesale portal. Please try again." onRetry={() => void r.refetch()} />;

  const notReady = error instanceof ApiError && (error.data as { code?: string }).code === "not_ready";
  const upgrade = error instanceof ApiError && Boolean((error.data as { upgrade?: boolean }).upgrade);
  const productsMissing = w.steps.some((s) => s.key === "products" && !s.done);
  const checked = r.dataUpdatedAt ? Math.round((Date.now() - r.dataUpdatedAt) / 60000) : 0;

  return (
    <div className="flex flex-col gap-6">
      <ChannelHeader title="Publishing and confirmation" lead="Check your wholesale portal is ready, publish it and confirm what buyers will see." />
      <WholesaleNav />
      <FlowColumns
        main={
          <Card title="Publishing checklist" subtitle="Review the wholesale setup before buyers can use the portal.">
            <Pill tone={w.ready ? "green" : "gold"}>{w.ready ? "Ready to publish" : "Not ready yet"}</Pill>
            <ul className="flex flex-col gap-3">
              {w.steps.map((s) => (
                <Step key={s.key} step={s} />
              ))}
            </ul>
            {productsMissing && (
              <ChannelState tag="Empty catalogue" tone="grey" title="No wholesale products yet" headingLevel={3} action={{ to: "/store/products/channels", label: "Add products to wholesale" }}>
                Assign products to the wholesale channel, with a wholesale price, to start building your business-buyer catalogue.
              </ChannelState>
            )}
            <div className="flex flex-col gap-2 border-t border-line-subtle pt-5">
              <h3 className="text-body-lg font-semibold text-ink-strong">Storefront addresses</h3>
              <p className="break-all text-body-sm text-ink-strong">
                Retail · <span className="text-ink-muted">{`${typeof window !== "undefined" ? window.location.origin : ""}${storefrontPath(store)}`}</span>
              </p>
              <p className="break-all text-body-sm text-ink-strong">
                Wholesale · <span className="text-ink-muted">{portalUrl(store)}</span>
              </p>
              {store.status === "draft" && (
                <p className="rounded-md bg-surface-tint-gold px-4 py-3 text-body-sm text-ink-strong">
                  Your store is still a draft. Buyers can open the wholesale portal once your store is published from the store overview.
                </p>
              )}
              <p className="text-caption text-ink-muted">Publishing updates the wholesale channel only. Existing orders and buyer records stay unchanged.</p>
            </div>
          </Card>
        }
        side={
          <Card title="Channel publishing">
            <div className="flex flex-col gap-2 rounded-md border border-line-card bg-surface-card px-4 py-4">
              <Pill tone={w.published ? "green" : w.ready ? "green" : "gold"}>{w.published ? "Wholesale live" : w.ready ? "Wholesale ready" : "Wholesale not ready"}</Pill>
              <p className="text-body-sm font-semibold text-ink-strong">Approved buyer portal</p>
              <p className="text-caption text-ink-muted">/wholesale · {access === "invite" ? "invite-only" : "buyer approval enabled"}</p>
            </div>
            {message && (
              <p role="status" className="rounded-md bg-success-bg px-4 py-3 text-body-sm text-success-ink">
                {message}
              </p>
            )}
            {notReady || (error && !upgrade) ? (
              <ChannelState tag="Publish failed" tone="red" title="We couldn't publish your wholesale portal" role="alert" headingLevel={3} action={!notReady ? <ErrorNote error={error} fallback="Something went wrong. Please try again." /> : undefined}>
                {notReady ? `${(error as ApiError).message} Fix the step marked in the checklist, then publish again.` : "Your portal hasn't changed."}
              </ChannelState>
            ) : upgrade ? (
              <div role="alert" className="flex flex-col gap-3 rounded-md bg-surface-tint-gold px-4 py-3">
                <p className="text-body-sm text-ink-strong">{(error as ApiError).message}</p>
                <ButtonLink to="/subscription" size="md" variant="secondary">
                  See plans
                </ButtonLink>
              </div>
            ) : null}
            <div className="rounded-lg bg-surface-tint-blue px-4 py-4">
              <p className="text-body-sm font-semibold text-ink-brand">You are in control</p>
              <p className="mt-2 text-caption text-ink-strong">You can unpublish the portal or change its rules at any time.</p>
            </div>
            {w.published ? (
              <Button variant="secondary" fullWidth onClick={() => setConfirmOff(true)}>
                Unpublish wholesale portal
              </Button>
            ) : (
              <Button fullWidth disabled={!w.ready} onClick={() => void run(true)} loading={publish.isPending} loadingText="Publishing…">
                Publish wholesale portal
              </Button>
            )}
            <ButtonLink to={portalPath(store)} target="_blank" rel="noopener" variant="secondary" fullWidth>
              Preview portal <IconExternalLink aria-hidden="true" className="size-4" />
            </ButtonLink>
            <p className="text-center text-caption text-ink-muted">{checked < 1 ? "Last checked just now" : `Last checked ${checked} min ago`}</p>
          </Card>
        }
      />
      <Dialog
        open={confirmOff}
        onClose={() => setConfirmOff(false)}
        tone="danger"
        title="Unpublish your wholesale portal?"
        description="Buyers won't be able to open the portal or place new orders. Existing orders and buyer records stay, and you can publish again any time."
        actions={
          <>
            <Button variant="secondary" onClick={() => setConfirmOff(false)}>
              Keep it live
            </Button>
            <Button variant="destructive" onClick={() => void run(false)} loading={publish.isPending} loadingText="Unpublishing…">
              Unpublish
            </Button>
          </>
        }
      />
    </div>
  );
}

function Step({ step: s }: { step: ReadinessStep }) {
  const fix = FIX[s.key];
  return (
    <li className="flex gap-3 rounded-md border border-line-card bg-surface-card px-4 py-3">
      <span aria-hidden="true" className={cn("w-[3px] shrink-0 rounded-full", s.done ? "bg-accent-green" : "bg-accent-gold")} />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-body-sm font-semibold text-ink-strong">
          {s.label}
          <span className="sr-only">{s.done ? " (done)" : " (to do)"}</span>
        </span>
        <span className="text-caption text-ink-muted">{s.detail}</span>
        {!s.done && fix && (
          <ButtonLink to={s.detail.includes("Selling channels") ? "/settings/channels" : fix.to} size="md" variant="tonal" className="mt-1 self-start">
            {s.detail.includes("Selling channels") ? "Open selling channels" : fix.label}
          </ButtonLink>
        )}
      </span>
    </li>
  );
}
