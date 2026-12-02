import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, NavLink, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { IconArrowRight, IconBook, IconCircleCheck, IconLifebuoy, IconPaperclip, IconSearch, IconSearchOff, IconStar, IconStarFilled, IconThumbDown, IconThumbUp, IconTicket } from "@tabler/icons-react";
import { FileHistory, type FileHistoryQuery } from "@/components/attachments/FileHistory";
import { Button, ButtonLink, Dialog, EmptyState, Field, SelectInput, Status, TextArea, TextInput, ListSkeleton } from "@/components/ui";
import { DetailRows, HelpPanel, IntroCard, PageTitle, Panel, TipList } from "@/components/page/Blocks";
import { ErrorNote } from "@/components/feedback/ErrorNote";
import { applyFieldErrors } from "@/lib/api/errorMessage";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useLeaveGuard } from "@/lib/nav/useLeaveGuard";
import { useUrlState } from "@/lib/nav/useUrlState";
import { SUPPORT_EMAIL } from "@/config/links";
import { shortDate } from "@/lib/format";
import { cn } from "@/lib/cn";
import type { Attachment } from "@/lib/attachments";
import { AttachmentPicker } from "@/components/attachments/AttachmentPicker";
import { ArticleBody } from "./ArticleBody";
import { issueContextRows } from "@/lib/support/issues";
import {
  HELP_CATEGORIES,
  PREFERRED_STARTS,
  PRIORITIES,
  SERVICE_TYPES,
  TICKET_CATEGORIES,
  categoryLabel,
  helpCategoryLabel,
  priorityLabel,
  requestStatus,
  serviceLabel,
  startLabel,
  ticketStatus,
  useCloseTicket,
  useConfirmTicket,
  useCreateServiceRequest,
  useRateTicket,
  useReopenTicket,
  useTicketFiles,
  useCreateTicket,
  useFaq,
  useFaqs,
  useReplyTicket,
  useServiceRequest,
  useServiceRequests,
  useTicket,
  useTickets,
  useVoteFaq,
  type Faq,
  type PreferredStart,
  type ServiceRequest,
  type ServiceType,
  type Ticket,
  type TicketCategory,
  type TicketPriority,
  type TicketReply,
  type TicketSummary,
  type TicketTimelineEntry,
} from "@/lib/support/api";

// Help & support (Figma 12.05–12.17): support centre, tickets, the help
// centre (FAQs) and the BiManage team service requests.

/** Skeleton rows while the screen loads (not a lone spinner). */
const Loading = ({ label }: { label?: string }) => <ListSkeleton label={label} />;

const dateTime = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString("en-NG", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }) : "";

function SupportTabs() {
  const tabs: Array<[string, string, boolean?]> = [
    ["/support", "Support centre", true],
    ["/support/tickets", "My tickets"],
    ["/support/help", "Help centre"],
  ];
  return (
    <nav aria-label="Support" className="-mx-5 overflow-x-auto px-5 lg:mx-0 lg:px-0">
      <ul className="flex w-max gap-1 rounded-md bg-surface-pale p-1">
        {tabs.map(([to, label, end]) => (
          <li key={to}>
            <NavLink to={to} end={end} className={({ isActive }) => cn("flex min-h-11 items-center rounded-sm px-4 text-action font-semibold", isActive ? "bg-surface-card text-ink-brand shadow-card" : "text-ink-muted hover:text-ink-brand")}>
              {label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function Pager({ page, totalPages, onPage }: { page: number; totalPages: number; onPage: (p: number) => void }) {
  if (totalPages <= 1) return null;
  return (
    <div className="mt-4 flex items-center justify-between">
      <Button size="md" variant="outlined" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        Previous
      </Button>
      <span className="text-body-sm text-ink-muted">
        Page {page} of {totalPages}
      </span>
      <Button size="md" variant="outlined" disabled={page >= totalPages} onClick={() => onPage(page + 1)}>
        Next
      </Button>
    </div>
  );
}

// ── Attachments ──────────────────────────────────────────────────────────

function AttachmentLinks({ files }: { files?: Attachment[] }) {
  if (!files?.length) return null;
  return (
    <ul className="mt-3 flex flex-wrap gap-2" aria-label="Attachments">
      {files.map((a, i) => (
        <li key={`${a.url}-${i}`}>
          <a href={a.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 rounded-full bg-surface-card px-3 py-1 text-body-sm text-ink-brand underline-offset-2 hover:underline">
            <IconPaperclip aria-hidden="true" className="size-4 shrink-0" />
            <span className="max-w-56 truncate">{a.name}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

// ── Rows shared by lists ─────────────────────────────────────────────────

function TicketRow({ t }: { t: TicketSummary }) {
  const st = ticketStatus(t.status);
  return (
    <li>
      <Link to={`/support/tickets/${t._id}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 py-3 hover:bg-surface-pale md:px-2">
        <span className="min-w-0">
          <span className="block text-caption font-semibold text-ink-brand">{t.ticketNumber}</span>
          <span className="block truncate font-semibold text-ink-strong">{t.subject}</span>
          <span className="block text-body-sm text-ink-muted">
            {categoryLabel(t.category)} · Updated {shortDate(t.updatedAt)}
          </span>
        </span>
        <Status tone={st.tone}>{st.label}</Status>
      </Link>
    </li>
  );
}

function RequestRow({ r }: { r: ServiceRequest }) {
  const st = requestStatus(r.status);
  return (
    <li>
      <Link to={`/support/service-requests/${r._id}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 py-3 hover:bg-surface-pale md:px-2">
        <span className="min-w-0">
          <span className="block text-caption font-semibold text-ink-brand">{r.requestNumber}</span>
          <span className="block truncate font-semibold text-ink-strong">{r.projectTitle}</span>
          <span className="block text-body-sm text-ink-muted">
            {serviceLabel(r.serviceType)} · {shortDate(r.createdAt)}
          </span>
        </span>
        <Status tone={st.tone}>{st.label}</Status>
      </Link>
    </li>
  );
}

// ── 12.09 Help & support centre ──────────────────────────────────────────

const TOPICS: Array<[TicketCategory, string, string]> = [
  ["billing", "Subscription & billing", "Plans, payments and receipts."],
  ["orders", "Order management", "Creating, updating and tracking orders."],
  ["store", "Store setup", "Building and publishing your online store."],
  ["bisupplynet", "BiSupplyNet & escrow", "Supplier orders and protected payments."],
  ["wallet", "Wallet & payouts", "Your balance, bank account and withdrawals."],
];

export function SupportCentrePage() {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const tickets = useTickets({ limit: 5 });
  const requests = useServiceRequests({ limit: 5 });

  const search = (e: FormEvent) => {
    e.preventDefault();
    const term = q.trim();
    navigate(term ? `/support/help?q=${encodeURIComponent(term)}` : "/support/help");
  };

  return (
    <div className="flex flex-col gap-6">
      <PageTitle actions={<ButtonLink to="/support/tickets/new" size="md">Submit a support ticket</ButtonLink>}>Help & support centre</PageTitle>
      <SupportTabs />
      <IntroCard eyebrow="Help when you need it" title="Find an answer or speak to the BiManage team.">
        Search the help centre, or send us a ticket and follow every reply here.
      </IntroCard>
      <form role="search" onSubmit={search} className="flex flex-col gap-3 md:flex-row md:items-end">
        <Field label="Search help articles" className="flex-1">
          <TextInput type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="For example: withdraw to my bank" />
        </Field>
        <Button type="submit">
          <IconSearch aria-hidden="true" className="size-4" /> Search
        </Button>
      </form>
      <section aria-labelledby="topics-title" className="flex flex-col gap-3">
        <h2 id="topics-title" className="text-title-sm text-ink-strong">
          Popular help topics
        </h2>
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2 lg:grid-cols-3">
          {TOPICS.map(([cat, title, body]) => (
            <li key={cat}>
              <Link to={`/support/help?category=${cat}`} className="flex h-full items-start gap-3 rounded-2xl border border-line-card bg-surface-card p-4 shadow-card hover:border-brand-navy">
                <IconBook aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-ink-brand" />
                <span>
                  <span className="block font-semibold text-ink-strong">{title}</span>
                  <span className="block text-body-sm text-ink-muted">{body}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Panel title="My support requests" subtitle="Your latest tickets and where they stand.">
          {tickets.isLoading ? (
            <Loading label="Loading your tickets…" />
          ) : tickets.error ? (
            <ErrorNote error={tickets.error} fallback="We couldn't load your tickets." onRetry={() => void tickets.refetch()} />
          ) : !tickets.data?.tickets.length ? (
            <div className="rounded-xl bg-surface-pale p-5">
              <p className="text-body-lg font-semibold text-ink-strong">No support requests yet</p>
              <p className="mt-1 text-body-sm text-ink-muted">When you send a ticket, you can follow it here.</p>
            </div>
          ) : (
            <ul className="flex flex-col divide-y divide-line-subtle">
              {tickets.data.tickets.map((t) => (
                <TicketRow key={t._id} t={t} />
              ))}
            </ul>
          )}
          <div className="mt-4 flex flex-col gap-3 md:flex-row">
            <ButtonLink to="/support/tickets/new" fullWidth>
              Submit a support ticket
            </ButtonLink>
            <ButtonLink to="/support/tickets" variant="outlined" fullWidth>
              View all
            </ButtonLink>
          </div>
        </Panel>
        <div className="flex flex-col gap-5">
          <Panel tone="pale" title="Need a custom service?" subtitle="The BiManage team can build your website, brand or social media for you.">
            <ButtonLink to="/support/service-requests/new" variant="outlined" fullWidth>
              Request a service <IconArrowRight aria-hidden="true" className="size-4" />
            </ButtonLink>
          </Panel>
          {requests.data?.requests.length ? (
            <Panel title="My service requests">
              <ul className="flex flex-col divide-y divide-line-subtle">
                {requests.data.requests.map((r) => (
                  <RequestRow key={r._id} r={r} />
                ))}
              </ul>
            </Panel>
          ) : requests.error ? (
            <ErrorNote error={requests.error} fallback="We couldn't load your service requests." onRetry={() => void requests.refetch()} />
          ) : null}
          <p className="text-body-sm text-ink-muted">
            You can also email{" "}
            <a className="text-ink-brand underline" href={`mailto:${SUPPORT_EMAIL}`}>
              {SUPPORT_EMAIL}
            </a>
            .
          </p>
        </div>
      </div>
    </div>
  );
}

// ── Tickets list ─────────────────────────────────────────────────────────

const FILTERS = [
  ["all", "All"],
  ["active", "Active"],
  ["resolved", "Resolved"],
  ["closed", "Closed"],
] as const;
type FilterKey = (typeof FILTERS)[number][0];

export function TicketsPage() {
  const [status, setStatus] = useUrlState<FilterKey>("status", "all", FILTERS.map(([k]) => k));
  const [pageKey, setPageKey] = useUrlState<string>("page", "1");
  const page = Math.max(1, Number(pageKey) || 1);
  const tickets = useTickets({ status: status === "all" ? "" : status, page, limit: 10 });

  return (
    <div className="flex flex-col gap-6">
      <PageTitle actions={<ButtonLink to="/support/tickets/new" size="md">Submit a support ticket</ButtonLink>}>My support tickets</PageTitle>
      <SupportTabs />
      <div role="radiogroup" aria-label="Ticket status" className="-mx-5 overflow-x-auto px-5 lg:mx-0 lg:px-0">
        <div className="flex w-max gap-1 rounded-md bg-surface-pale p-1">
          {FILTERS.map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={status === k}
              onClick={() => {
                setStatus(k);
                setPageKey("1");
              }}
              className={cn("min-h-11 rounded-sm px-4 text-action font-semibold", status === k ? "bg-surface-card text-ink-brand shadow-card" : "text-ink-muted")}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <Panel>
        {tickets.isLoading ? (
          <Loading label="Loading your tickets…" />
        ) : tickets.error ? (
          <ErrorNote error={tickets.error} fallback="We couldn't load your tickets." onRetry={() => void tickets.refetch()} />
        ) : !tickets.data?.tickets.length ? (
          <EmptyState
            className="border-0 p-0"
            icon={<IconTicket className="size-7" />}
            title={status === "all" ? "No support tickets yet" : "No tickets here"}
            body={status === "all" ? "Send a ticket and the BiManage team will reply here." : "Try another filter."}
            action={status === "all" ? <ButtonLink to="/support/tickets/new" size="md">Submit a support ticket</ButtonLink> : undefined}
          />
        ) : (
          <>
            <ul className="flex flex-col divide-y divide-line-subtle">
              {tickets.data.tickets.map((t) => (
                <TicketRow key={t._id} t={t} />
              ))}
            </ul>
            <Pager page={page} totalPages={tickets.data.totalPages} onPage={(p) => setPageKey(String(p))} />
          </>
        )}
      </Panel>
    </div>
  );
}

// ── 12.05 Submit a support request ───────────────────────────────────────

const ticketSchema = z.object({
  subject: z.string().trim().min(3, "Give your request a title (at least 3 characters).").max(150, "Keep the title under 150 characters."),
  category: z.string().min(1, "Choose a category."),
  priority: z.enum(["low", "medium", "high"]),
  relatedReference: z.string().trim().max(100, "Keep the reference under 100 characters."),
  message: z.string().trim().min(5, "Describe what's happening (at least 5 characters).").max(5000, "Keep the description under 5,000 characters."),
  contactEmail: z.union([z.literal(""), z.string().trim().email("Enter a valid email address.")]),
});
type TicketForm = z.infer<typeof ticketSchema>;

export function NewTicketPage() {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const create = useCreateTicket();
  const [files, setFiles] = useState<Attachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [formError, setFormError] = useState<unknown>(null);
  const preset = params.get("category");
  const { register, handleSubmit, setError, formState, resetField, getValues } = useForm<TicketForm>({
    resolver: zodResolver(ticketSchema),
    defaultValues: {
      subject: "",
      category: TICKET_CATEGORIES.some(([k]) => k === preset) ? preset! : "",
      priority: "medium",
      relatedReference: params.get("ref") ?? "",
      message: "",
      contactEmail: user?.email ?? "",
    },
  });
  const guard = useLeaveGuard((formState.isDirty || files.length > 0) && !formState.isSubmitSuccessful);

  // The signed-in user may load after the form: use their email as the default.
  useEffect(() => {
    if (user?.email && !getValues("contactEmail")) resetField("contactEmail", { defaultValue: user.email });
  }, [user?.email, getValues, resetField]);

  const onSubmit = handleSubmit(async (v) => {
    setFormError(null);
    try {
      const res = await create.mutateAsync({
        subject: v.subject,
        message: v.message,
        category: v.category as TicketCategory,
        priority: v.priority as TicketPriority,
        ...(v.relatedReference ? { relatedReference: v.relatedReference } : {}),
        ...(v.contactEmail ? { contactEmail: v.contactEmail } : {}),
        ...(files.length ? { attachments: files } : {}),
      });
      guard.allow();
      navigate(`/support/tickets/${res.ticket._id}?created=1`);
    } catch (err) {
      if (!applyFieldErrors(err, setError, ["subject", "message", "category", "priority", "relatedReference", "contactEmail"])) setFormError(err);
    }
  });
  const e = formState.errors;

  return (
    <div className="flex flex-col gap-6">
      {guard.dialog}
      <PageTitle>Submit a support request</PageTitle>
      <IntroCard eyebrow="Support / New ticket" title="Tell us what's happening.">
        The more detail you share, the faster the team can help.
      </IntroCard>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <form noValidate onSubmit={onSubmit} className="flex flex-col gap-5">
          <Panel title="Request details" subtitle="Fields marked * are required.">
            <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2 md:gap-x-10 md:gap-y-6">
              <Field label="Request title" required error={e.subject?.message} className="md:col-span-2">
                <TextInput maxLength={150} placeholder="For example: My withdrawal hasn't arrived" {...register("subject")} />
              </Field>
              <Field label="Category" required error={e.category?.message}>
                <SelectInput {...register("category")}>
                  <option value="">Choose a category</option>
                  {TICKET_CATEGORIES.map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </SelectInput>
              </Field>
              <Field label="Priority" error={e.priority?.message}>
                <SelectInput {...register("priority")}>
                  {PRIORITIES.map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </SelectInput>
              </Field>
              <Field label="Related reference" hint="Optional. An order, invoice or withdrawal number." error={e.relatedReference?.message}>
                <TextInput placeholder="For example: WD-2026-0032" {...register("relatedReference")} />
              </Field>
              <Field label="Contact email" hint="We send reply updates here." error={e.contactEmail?.message}>
                <TextInput type="email" autoComplete="email" {...register("contactEmail")} />
              </Field>
              <Field label="Description" required error={e.message?.message} className="md:col-span-2">
                <TextArea rows={6} maxLength={5000} placeholder="What happened, what you expected, and any steps you tried." {...register("message")} />
              </Field>
              <div className="md:col-span-2">
                <AttachmentPicker value={files} onChange={setFiles} onBusy={setUploading} />
              </div>
            </div>
          </Panel>
          <ErrorNote error={formError} fallback="We couldn't send your request. Please try again." />
          <Button type="submit" className="md:self-end md:px-10" loading={create.isPending} loadingText="Sending…" disabled={uploading}>
            Submit request
          </Button>
        </form>
        <HelpPanel
          items={[
            ["Tracking", "Ticket created on submission"],
            ["Updates", "Email and notification"],
            ["Evidence", "Attach files if helpful"],
            ["Resolution", "Support replies in ticket thread"],
          ]}
        />
      </div>
    </div>
  );
}

// ── 12.06 Ticket detail (+ 12.12 confirmation when ?created=1) ───────────

export function TicketDetailPage() {
  const { id = "" } = useParams();
  const [params] = useSearchParams();
  const ticket = useTicket(id);
  if (ticket.isLoading) return <Loading label="Loading your ticket…" />;
  if (ticket.error || !ticket.data) return <ErrorNote error={ticket.error} fallback="We couldn't load this ticket. Please try again." onRetry={() => void ticket.refetch()} />;
  return <TicketDetail t={ticket.data} created={params.get("created") === "1"} />;
}

function TicketDetail({ t, created }: { t: Ticket; created: boolean }) {
  const st = ticketStatus(t.status);
  const [confirmClose, setConfirmClose] = useState(false);
  const close = useCloseTicket(t._id);
  const done = t.status === "closed" || t.status === "resolved";
  const thread: TicketReply[] = [{ _id: "original", by: "user", message: t.message, attachments: t.attachments, createdAt: t.createdAt }, ...(t.replies ?? [])];

  return (
    <div className="flex flex-col gap-6">
      <PageTitle actions={t.status !== "closed" ? <Button size="md" variant="outlined" onClick={() => setConfirmClose(true)}>Close ticket</Button> : undefined}>Support ticket {t.ticketNumber}</PageTitle>
      {created && (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          <Panel title="Your request is in the right hands." subtitle="The BiManage support team has your ticket.">
            <div className="flex flex-col gap-5">
              <div className="flex items-center gap-3 rounded-xl bg-success-bg px-4 py-4 text-success">
                <IconCircleCheck aria-hidden="true" className="size-6 shrink-0" />
                <p className="text-body-lg font-semibold">Ticket {t.ticketNumber} created</p>
              </div>
              <DetailRows
                rows={[
                  ["Ticket opened", dateTime(t.createdAt)],
                  ["Category", categoryLabel(t.category)],
                  ["Status", t.status === "open" ? "Open · Awaiting support response" : st.label],
                  ["Contact", "Reply updates by email and in-app"],
                ]}
              />
            </div>
          </Panel>
          <TipList
            title="Next steps"
            tips={[
              { title: "Ticket received", body: `We've logged your request as ${t.ticketNumber}.` },
              { title: "Team reviews your message", body: "Target response within 24 hours." },
              { title: "Track your ticket", body: "Replies appear on this page and in your notifications." },
            ]}
          />
        </div>
      )}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-5">
          <Panel title={t.subject}>
            <ol className="flex flex-col gap-4" aria-label="Conversation">
              {thread.map((r) => (
                <li key={r._id} className={cn("rounded-xl px-4 py-3", r.by === "admin" ? "bg-surface-tint-blue" : "bg-surface-pale")}>
                  <p className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-semibold text-ink-strong">{r.by === "admin" ? "BiManage support" : "You"}</span>
                    <span className="text-caption text-ink-muted">{dateTime(r.createdAt)}</span>
                  </p>
                  <p className="mt-2 whitespace-pre-line break-words text-body-sm text-ink-secondary">{r.message}</p>
                  <AttachmentLinks files={r.attachments} />
                </li>
              ))}
            </ol>
          </Panel>
          {t.timeline && t.timeline.length > 0 && <TicketTimeline entries={t.timeline} />}
          <ReplyBox t={t} done={done} />
          <ErrorNote error={close.error} fallback="We couldn't close this ticket. Please try again." />
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          {t.actions && (t.actions.canConfirm || t.actions.canRate || t.actions.canReopen || t.rating) && <ResolutionFeedback t={t} />}
          <Panel tone="pale" title="Ticket details">
            <DetailRows
              rows={[
                ["Status", <Status tone={st.tone}>{st.label}</Status>],
                ["Category", categoryLabel(t.category)],
                ["Priority", priorityLabel(t.priority)],
                ...(t.relatedReference ? ([["Reference", t.relatedReference]] as Array<[string, ReactNode]>) : []),
                ["Opened", shortDate(t.createdAt)],
                ["Updated", shortDate(t.updatedAt)],
                ...(t.contactEmail ? ([["Contact email", <span className="break-all">{t.contactEmail}</span>]] as Array<[string, ReactNode]>) : []),
              ]}
            />
            <ButtonLink to="/support/tickets" variant="outlined" size="md" className="mt-5">
              All my tickets
            </ButtonLink>
          </Panel>
          <TicketFiles id={t._id} />
          {issueContextRows(t.meta?.issueContext).length > 0 && (
            <Panel tone="pale" title="Technical details" subtitle="Sent with your report so support can see where it happened.">
              {/* Stacked (label above value): page addresses and browser strings are long and unbroken, so a two-column row squeezes them into a sliver in the narrow side column. */}
              <dl className="flex flex-col gap-3 text-body-lg">
                {issueContextRows(t.meta?.issueContext).map(([k, v]) => (
                  <div key={k} className="min-w-0">
                    <dt className="text-body-sm text-ink-muted">{k}</dt>
                    <dd className="break-words text-ink-strong">{v}</dd>
                  </div>
                ))}
              </dl>
            </Panel>
          )}
        </div>
      </div>
      <Dialog
        open={confirmClose}
        onClose={() => setConfirmClose(false)}
        title="Close this ticket?"
        description="Close it if your problem is solved. You can reply later to reopen it."
        actions={
          <>
            <Button variant="outlined" onClick={() => setConfirmClose(false)}>
              Keep it open
            </Button>
            <Button loading={close.isPending} onClick={() => close.mutate(undefined, { onSettled: () => setConfirmClose(false) })}>
              Close ticket
            </Button>
          </>
        }
      />
    </div>
  );
}

// ── Ticket resolution & feedback (Figma 26 Nov) ──────────────────────────

const TIMELINE_DOT: Record<string, string> = {
  resolved: "bg-success",
  confirmed: "bg-success",
  reopened: "bg-warning",
  rated: "bg-ink-brand",
};

function TicketTimeline({ entries }: { entries: TicketTimelineEntry[] }) {
  return (
    <Panel title="Timeline" subtitle="Everything that happened on this ticket.">
      <ol className="flex flex-col" aria-label="Ticket timeline">
        {entries.map((e, i) => (
          <li key={`${e.type}-${e.at}-${i}`} className="grid grid-cols-[1rem_minmax(0,1fr)] gap-3 pb-4 last:pb-0">
            <span aria-hidden="true" className="relative flex justify-center">
              <span className={cn("mt-1.5 size-2.5 rounded-full", TIMELINE_DOT[e.type] ?? "bg-line-strong")} />
              {i < entries.length - 1 && <span className="absolute top-5 -bottom-1 w-px bg-line-subtle" />}
            </span>
            <span className="min-w-0">
              <span className="block font-semibold text-ink-strong">{e.title}</span>
              <span className="block break-words text-body-sm text-ink-muted">
                {dateTime(e.at)}
                {e.detail ? ` · ${e.detail}` : ""}
              </span>
            </span>
          </li>
        ))}
      </ol>
    </Panel>
  );
}

function Stars({ value, onChange, disabled }: { value: number; onChange: (n: number) => void; disabled?: boolean }) {
  return (
    <div role="radiogroup" aria-label="Rate your experience" className="flex flex-wrap gap-1">
      {[1, 2, 3, 4, 5].map((n) => {
        const on = n <= value;
        const Icon = on ? IconStarFilled : IconStar;
        return (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={`${n} star${n === 1 ? "" : "s"}`}
            disabled={disabled}
            onClick={() => onChange(n)}
            className={cn("grid size-11 place-items-center rounded-md", on ? "text-warning" : "text-ink-muted hover:text-ink-brand")}
          >
            <Icon aria-hidden="true" className="size-6" />
          </button>
        );
      })}
    </div>
  );
}

const RATING_WORDS = ["", "Poor", "Fair", "Good", "Very good", "Excellent"];

function ResolutionFeedback({ t }: { t: Ticket }) {
  const actions = t.actions!;
  const confirm = useConfirmTicket(t._id);
  const rate = useRateTicket(t._id);
  const reopen = useReopenTicket(t._id);
  const [score, setScore] = useState(0);
  const [comment, setComment] = useState("");
  const [reopenOpen, setReopenOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | undefined>();
  const [done, setDone] = useState<string | null>(null);
  const withComment = (n: number) => ({ score: n, ...(comment.trim() ? { comment: comment.trim() } : {}) });

  const sendReopen = () => {
    const text = reason.trim();
    if (text.length < 5) {
      setReasonError("Tell us what's still not working (at least 5 characters).");
      return;
    }
    setReasonError(undefined);
    reopen.mutate(
      { reason: text },
      {
        onSuccess: (r) => {
          setDone(r.message);
          setReopenOpen(false);
          setReason("");
        },
      }
    );
  };

  return (
    <Panel tone="pale" title="Resolution feedback">
      <div className="flex flex-col gap-5">
        <DetailRows rows={[["Resolution status", t.statusLabel ?? ticketStatus(t.status).label]]} />
        {actions.canConfirm && (
          <div className="flex flex-col gap-1">
            <p className="font-semibold text-ink-strong">Was the issue fixed?</p>
            <p className="text-body-sm text-ink-muted">Support marked this ticket resolved. Confirm to close it, or reopen it if it's still not working.</p>
          </div>
        )}
        {t.rating ? (
          <p className="flex items-start gap-2 text-body-sm text-ink-secondary">
            <IconStarFilled aria-hidden="true" className="size-5 shrink-0 text-warning" />
            <span className="min-w-0 break-words">
              You rated this {t.rating.score} out of 5{t.rating.comment ? `: "${t.rating.comment}"` : "."}
            </span>
          </p>
        ) : (
          (actions.canRate || actions.canConfirm) && (
            <div className="flex flex-col gap-2">
              <p className="font-semibold text-ink-strong">Rate your experience</p>
              <Stars value={score} onChange={setScore} disabled={confirm.isPending || rate.isPending} />
              <p className="text-body-sm text-ink-muted" aria-live="polite">
                {score ? `${score} out of 5: ${RATING_WORDS[score]}` : "Select a rating"}
              </p>
              {score > 0 && (
                <Field label="Anything to add? (optional)">
                  <TextArea rows={2} maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} />
                </Field>
              )}
            </div>
          )
        )}
        <ErrorNote error={confirm.error || rate.error} fallback="We couldn't save that. Please try again." />
        {done && (
          <p role="status" className="text-body-sm text-success-ink">
            {done}
          </p>
        )}
        <div className="flex flex-col gap-2">
          {actions.canConfirm && (
            <Button loading={confirm.isPending} loadingText="Confirming…" onClick={() => confirm.mutate(score ? withComment(score) : {}, { onSuccess: (r) => setDone(r.message) })}>
              Confirm resolution
            </Button>
          )}
          {!actions.canConfirm && actions.canRate && !t.rating && (
            <Button disabled={!score} loading={rate.isPending} loadingText="Sending…" onClick={() => score && rate.mutate(withComment(score), { onSuccess: (r) => setDone(r.message) })}>
              Send rating
            </Button>
          )}
          {actions.canReopen && (
            <Button variant="outlined" onClick={() => setReopenOpen(true)}>
              {actions.canConfirm ? "No, reopen ticket" : "Reopen ticket"}
            </Button>
          )}
          {actions.canReopen && actions.reopenUntil && <p className="text-caption text-ink-muted">You can reopen this ticket until {shortDate(actions.reopenUntil)}.</p>}
        </div>
      </div>
      <Dialog
        open={reopenOpen}
        onClose={() => setReopenOpen(false)}
        title="Reopen this ticket?"
        description="Tell support what's still not working. Your message is added to the ticket."
        actions={
          <>
            <Button variant="outlined" onClick={() => setReopenOpen(false)}>
              Cancel
            </Button>
            <Button loading={reopen.isPending} loadingText="Reopening…" onClick={sendReopen}>
              Reopen ticket
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <Field label="What's still not working?" error={reasonError}>
            <TextArea rows={4} maxLength={2000} value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
          <ErrorNote error={reopen.error} fallback="We couldn't reopen the ticket. Please try again." />
        </div>
      </Dialog>
    </Panel>
  );
}

function TicketFiles({ id }: { id: string }) {
  const [query, setQuery] = useState<FileHistoryQuery>({ kind: "", q: "", page: 1 });
  const files = useTicketFiles(id, query);
  // Older servers (or tickets without files) show nothing here.
  if (files.isError && !files.data) return null;
  if (files.data && files.data.counts.all === 0 && !query.q && !query.kind) return null;
  return (
    <Panel tone="pale" title="Attachment history" subtitle="Every file shared on this ticket.">
      <FileHistory data={files.data} isLoading={files.isLoading} error={files.error} onRetry={() => void files.refetch()} query={query} onQuery={setQuery} />
    </Panel>
  );
}

function ReplyBox({ t, done }: { t: Ticket; done: boolean }) {
  const reply = useReplyTicket(t._id);
  const [text, setText] = useState("");
  const [files, setFiles] = useState<Attachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [sent, setSent] = useState(false);
  const guard = useLeaveGuard(Boolean(text.trim()) || files.length > 0);

  const send = (e: FormEvent) => {
    e.preventDefault();
    setSent(false);
    const message = text.trim();
    if (!message) {
      setError("Write your reply first.");
      return;
    }
    if (message.length > 5000) {
      setError("Keep your reply under 5,000 characters.");
      return;
    }
    setError(undefined);
    reply.mutate(
      { message, ...(files.length ? { attachments: files } : {}) },
      {
        onSuccess: () => {
          setText("");
          setFiles([]);
          setSent(true);
        },
      }
    );
  };

  return (
    <form noValidate onSubmit={send}>
      {guard.dialog}
      <Panel title="Reply" subtitle={done ? "Replying reopens this ticket." : "The support team sees your reply straight away."}>
        <div className="flex flex-col gap-4">
          <Field label="Your reply" error={error}>
            <TextArea rows={4} maxLength={5000} value={text} onChange={(e) => setText(e.target.value)} />
          </Field>
          <AttachmentPicker value={files} onChange={setFiles} onBusy={setUploading} />
          <ErrorNote error={reply.error} fallback="We couldn't send your reply. Please try again." />
          {sent && (
            <p role="status" className="text-body-sm text-success-ink">
              Reply sent.
            </p>
          )}
          <Button type="submit" className="md:self-end md:px-10" loading={reply.isPending} loadingText="Sending…" disabled={uploading}>
            Send reply
          </Button>
        </div>
      </Panel>
    </form>
  );
}

// ── 12.07 Help centre ────────────────────────────────────────────────────

const HELP_TOPICS: Array<[string, string]> = [["", "All topics"], ...HELP_CATEGORIES];
const articleHref = (f: Faq) => `/support/help/${encodeURIComponent(f.slug || f._id)}`;

function ArticleRow({ f, showCategory }: { f: Faq; showCategory: boolean }) {
  return (
    <li>
      <Link to={articleHref(f)} className="flex items-center justify-between gap-4 py-3 hover:bg-surface-pale md:px-2">
        <span className="min-w-0">
          <span className="block font-semibold text-ink-strong">{f.question}</span>
          {f.summary ? <span className="block text-body-sm text-ink-secondary">{f.summary}</span> : null}
          <span className="block text-body-sm text-ink-muted">
            {showCategory ? `${helpCategoryLabel(f.category)} · ` : ""}
            {f.readMinutes ?? 1} min read
          </span>
        </span>
        <IconArrowRight aria-hidden="true" className="size-4 shrink-0 text-ink-brand" />
      </Link>
    </li>
  );
}

export function HelpCentrePage() {
  const [q, setQ] = useUrlState<string>("q", "");
  const [category, setCategory] = useUrlState<string>("category", "");
  const [text, setText] = useState(q);
  const faqs = useFaqs(q, category);

  // Typing searches after a short pause; Back/links that change ?q update the box.
  useEffect(() => {
    const term = text.trim();
    if (term === q) return;
    const t = setTimeout(() => setQ(term), 300);
    return () => clearTimeout(t);
  }, [text, q, setQ]);
  useEffect(() => {
    setText((cur) => (cur.trim() === q ? cur : q));
  }, [q]);

  const filtered = Boolean(q || category);
  return (
    <div className="flex flex-col gap-6">
      <PageTitle actions={<ButtonLink to="/support/tickets/new" size="md" variant="outlined">Contact support</ButtonLink>}>Guided help articles</PageTitle>
      <p className="-mt-4 text-body-sm text-ink-muted">Follow step-by-step guidance and open a support request if you still need help.</p>
      <SupportTabs />
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          setQ(text.trim());
        }}
      >
        <Field label="Search help articles">
          <TextInput type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Search by question or keyword" trailing={<IconSearch aria-hidden="true" className="size-icon text-ink-muted" />} />
        </Field>
      </form>
      <div role="radiogroup" aria-label="Help topic" className="-mx-5 overflow-x-auto px-5 lg:mx-0 lg:px-0">
        <div className="flex w-max gap-2">
          {HELP_TOPICS.map(([k, label]) => (
            <button
              key={k || "all"}
              type="button"
              role="radio"
              aria-checked={category === k}
              onClick={() => setCategory(k)}
              className={cn("min-h-11 rounded-full border px-4 text-action font-semibold", category === k ? "border-brand-navy bg-brand-navy text-ink-on-brand" : "border-line-default bg-surface-card text-ink-brand")}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {faqs.isLoading ? (
        <Loading label="Loading help articles…" />
      ) : faqs.error ? (
        <ErrorNote error={faqs.error} fallback="We couldn't load the help articles." onRetry={() => void faqs.refetch()} />
      ) : !faqs.data?.length ? (
        <EmptyState
          icon={<IconSearchOff className="size-7" />}
          title={filtered ? "No articles match your search" : "No help articles yet"}
          body="Try other words, or ask the BiManage team directly."
          action={
            <ButtonLink to="/support/tickets/new" size="md">
              Contact support
            </ButtonLink>
          }
        />
      ) : filtered ? (
        <Panel>
          <ul className="flex flex-col divide-y divide-line-subtle">
            {faqs.data.map((f) => (
              <ArticleRow key={f._id} f={f} showCategory={!category} />
            ))}
          </ul>
        </Panel>
      ) : (
        // All topics: grouped under each topic, in the order of the topic list
        // (any category the list doesn't know yet goes last).
        <div className="flex flex-col gap-5">
          {[...new Set([...HELP_CATEGORIES.map(([k]) => k), ...faqs.data.map((f) => f.category)])].map((k) => {
            const list = faqs.data.filter((f) => f.category === k);
            return list.length ? (
              <Panel key={k} title={helpCategoryLabel(k)}>
                <ul className="flex flex-col divide-y divide-line-subtle">
                  {list.map((f) => (
                    <ArticleRow key={f._id} f={f} showCategory={false} />
                  ))}
                </ul>
              </Panel>
            ) : null;
          })}
        </div>
      )}
    </div>
  );
}

// ── Help article ─────────────────────────────────────────────────────────

export function HelpArticlePage() {
  const { id = "" } = useParams();
  const faq = useFaq(id);
  // The link may use the slug; votes go by the article's id.
  const vote = useVoteFaq(faq.data?._id ?? id);
  if (faq.isLoading) return <Loading label="Loading the article…" />;
  if (faq.error || !faq.data) return <ErrorNote error={faq.error} fallback="We couldn't load this article. Please try again." onRetry={() => void faq.refetch()} />;
  const f = faq.data;
  // Ticket categories are fewer than help topics: preset only when it exists.
  const ticketCategory = TICKET_CATEGORIES.some(([k]) => k === f.category) ? f.category : "";
  const thanks = vote.data ? (vote.data.alreadyVoted ? "Thanks, we already have your feedback." : "Thanks for your feedback.") : null;

  return (
    <div className="flex flex-col gap-6">
      <Link to="/support/help" className="self-start text-body-sm font-semibold text-ink-brand underline-offset-2 hover:underline">
        ← Help centre
      </Link>
      <PageTitle>{f.question}</PageTitle>
      <p className="-mt-4 text-body-sm text-ink-muted">
        <Link to={`/support/help?category=${encodeURIComponent(f.category)}`} className="text-ink-brand underline-offset-2 hover:underline">
          {helpCategoryLabel(f.category)}
        </Link>{" "}
        · {f.readMinutes ?? 1} min read{f.updatedAt ? ` · Updated ${shortDate(f.updatedAt)}` : ""}
      </p>
      {f.summary ? <p className="-mt-2 text-body-lg text-ink-secondary">{f.summary}</p> : null}
      <Panel>
        <ArticleBody body={f.answer} />
      </Panel>
      <Panel tone="pale" title="Was this helpful?">
        {thanks ? (
          <p role="status" className="text-body-sm text-success-ink">
            {thanks}
          </p>
        ) : (
          <div className="flex gap-3">
            <Button size="md" variant="outlined" disabled={vote.isPending} onClick={() => vote.mutate(true)}>
              <IconThumbUp aria-hidden="true" className="size-4" /> Yes
            </Button>
            <Button size="md" variant="outlined" disabled={vote.isPending} onClick={() => vote.mutate(false)}>
              <IconThumbDown aria-hidden="true" className="size-4" /> No
            </Button>
          </div>
        )}
        <ErrorNote error={vote.error} fallback="We couldn't save your feedback." className="mt-3" />
      </Panel>
      <Link to={ticketCategory ? `/support/tickets/new?category=${encodeURIComponent(ticketCategory)}` : "/support/tickets/new"} className="flex items-center gap-2 self-start font-semibold text-ink-brand underline-offset-2 hover:underline">
        <IconLifebuoy aria-hidden="true" className="size-5" /> Still need help? Create a support ticket
      </Link>
    </div>
  );
}

// ── 12.14 Request a BiManage team service ───────────────────────────────────

const optional = (max: number, label: string) => z.string().trim().max(max, `Keep ${label} under ${max} characters.`);
const serviceSchema = z.object({
  projectTitle: z.string().trim().min(3, "Give your project a title (at least 3 characters).").max(150, "Keep the title under 150 characters."),
  serviceType: z.string().min(1, "Choose the service you need."),
  preferredStart: z.enum(["asap", "within_30_days", "within_90_days", "flexible"]),
  businessName: optional(150, "the business name"),
  brandMaterials: optional(500, "brand materials"),
  description: z.string().trim().min(10, "Describe your goals (at least 10 characters).").max(5000, "Keep the goals under 5,000 characters."),
  contactEmail: z.string().trim().min(1, "Enter your email address.").email("Enter a valid email address."),
  contactPhone: optional(30, "the phone number"),
  budget: optional(100, "the budget"),
  timeline: optional(100, "the timeline"),
});
type ServiceForm = z.infer<typeof serviceSchema>;

export function NewServiceRequestPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const create = useCreateServiceRequest();
  const [files, setFiles] = useState<Attachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [formError, setFormError] = useState<unknown>(null);
  const { register, handleSubmit, setError, formState, resetField, getValues } = useForm<ServiceForm>({
    resolver: zodResolver(serviceSchema),
    defaultValues: { projectTitle: "", serviceType: "", preferredStart: "within_30_days", businessName: "", brandMaterials: "", description: "", contactEmail: user?.email ?? "", contactPhone: "", budget: "", timeline: "" },
  });
  const guard = useLeaveGuard((formState.isDirty || files.length > 0) && !formState.isSubmitSuccessful);

  useEffect(() => {
    if (user?.email && !getValues("contactEmail")) resetField("contactEmail", { defaultValue: user.email });
  }, [user?.email, getValues, resetField]);

  const onSubmit = handleSubmit(async (v) => {
    setFormError(null);
    const opt = (k: "businessName" | "brandMaterials" | "contactPhone" | "budget" | "timeline") => (v[k] ? { [k]: v[k] } : {});
    try {
      const res = await create.mutateAsync({
        projectTitle: v.projectTitle,
        serviceType: v.serviceType as ServiceType,
        preferredStart: v.preferredStart as PreferredStart,
        contactEmail: v.contactEmail,
        description: v.description,
        ...opt("businessName"),
        ...opt("brandMaterials"),
        ...opt("contactPhone"),
        ...opt("budget"),
        ...opt("timeline"),
        ...(files.length ? { referenceFiles: files } : {}),
      });
      guard.allow();
      navigate(`/support/service-requests/${res.request._id}?created=1`);
    } catch (err) {
      if (!applyFieldErrors(err, setError, ["projectTitle", "serviceType", "preferredStart", "businessName", "brandMaterials", "description", "contactEmail", "contactPhone", "budget", "timeline"])) setFormError(err);
    }
  });
  const e = formState.errors;

  return (
    <div className="flex flex-col gap-6">
      {guard.dialog}
      <PageTitle>Request a BiManage team service</PageTitle>
      <IntroCard eyebrow="Support / Custom service" title="Let the BiManage team build it with you.">
        Tell us what you need. The team follows up within 48 hours.
      </IntroCard>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <form noValidate onSubmit={onSubmit} className="flex flex-col gap-5">
          <Panel title="Project details" subtitle="Fields marked * are required.">
            <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2 md:gap-x-10 md:gap-y-6">
              <Field label="Project title" required error={e.projectTitle?.message} className="md:col-span-2">
                <TextInput maxLength={150} placeholder="For example: New website for my shop" {...register("projectTitle")} />
              </Field>
              <Field label="Service required" required error={e.serviceType?.message}>
                <SelectInput {...register("serviceType")}>
                  <option value="">Choose a service</option>
                  {SERVICE_TYPES.map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </SelectInput>
              </Field>
              <Field label="Preferred start" error={e.preferredStart?.message}>
                <SelectInput {...register("preferredStart")}>
                  {PREFERRED_STARTS.map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </SelectInput>
              </Field>
              <Field label="Business name" error={e.businessName?.message}>
                <TextInput placeholder="Leave blank to use your business profile name" {...register("businessName")} />
              </Field>
              <Field label="Brand materials" hint="Optional." error={e.brandMaterials?.message}>
                <TextInput placeholder="For example: Logo and visual guidelines" {...register("brandMaterials")} />
              </Field>
              <Field label="Project goals" required error={e.description?.message} className="md:col-span-2">
                <TextArea rows={6} maxLength={5000} placeholder="What should the project achieve, and for whom?" {...register("description")} />
              </Field>
              <div className="md:col-span-2">
                <AttachmentPicker label="Reference files" value={files} onChange={setFiles} onBusy={setUploading} />
              </div>
              <Field label="Contact email" required error={e.contactEmail?.message}>
                <TextInput type="email" autoComplete="email" {...register("contactEmail")} />
              </Field>
              <Field label="Contact phone" hint="Optional." error={e.contactPhone?.message}>
                <TextInput type="tel" autoComplete="tel" {...register("contactPhone")} />
              </Field>
              <Field label="Budget" hint="Optional." error={e.budget?.message}>
                <TextInput placeholder="For example: ₦300,000" {...register("budget")} />
              </Field>
              <Field label="Timeline" hint="Optional." error={e.timeline?.message}>
                <TextInput placeholder="For example: Ready by March" {...register("timeline")} />
              </Field>
            </div>
          </Panel>
          <ErrorNote error={formError} fallback="We couldn't send your request. Please try again." />
          <Button type="submit" className="md:self-end md:px-10" loading={create.isPending} loadingText="Sending…" disabled={uploading}>
            Send request
          </Button>
        </form>
        <TipList
          title="How it works"
          tips={[
            { title: "Send your request", body: "You get a request reference straight away." },
            { title: "The BiManage team follows up", body: "Within 48 hours, by email or phone." },
            { title: "Agree the details", body: "Scope, price and timing are agreed before any work starts." },
          ]}
        />
      </div>
    </div>
  );
}

// ── 12.17 Service request received / detail ──────────────────────────────

export function ServiceRequestDetailPage() {
  const { id = "" } = useParams();
  const [params] = useSearchParams();
  const req = useServiceRequest(id);
  if (req.isLoading) return <Loading label="Loading your request…" />;
  if (req.error || !req.data) return <ErrorNote error={req.error} fallback="We couldn't load this request. Please try again." onRetry={() => void req.refetch()} />;
  const r = req.data;
  const created = params.get("created") === "1";
  const st = requestStatus(r.status);

  return (
    <div className="flex flex-col gap-6">
      <PageTitle>{created ? "Service request received" : r.projectTitle}</PageTitle>
      {created && (
        <div className="flex items-center gap-3 rounded-xl bg-success-bg px-4 py-4 text-success">
          <IconCircleCheck aria-hidden="true" className="size-6 shrink-0" />
          <p className="text-body-lg font-semibold">The BiManage team will follow up with you within 48 hours.</p>
        </div>
      )}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Panel title={created ? r.projectTitle : "Request details"}>
          <div className="flex flex-col gap-5">
            <DetailRows
              rows={[
                ["Service", serviceLabel(r.serviceType)],
                ["Business", r.businessName || "Your business profile name"],
                ["Request reference", r.requestNumber],
                ["Follow-up", "Within 48 hours"],
                ["Status", <Status tone={st.tone}>{st.label}</Status>],
                ["Preferred start", startLabel(r.preferredStart)],
                ...(r.budget ? ([["Budget", r.budget]] as Array<[string, ReactNode]>) : []),
                ...(r.timeline ? ([["Timeline", r.timeline]] as Array<[string, ReactNode]>) : []),
              ]}
            />
            {!created && <p className="whitespace-pre-line break-words text-body-sm text-ink-secondary">{r.description}</p>}
            <AttachmentLinks files={r.referenceFiles} />
            <ButtonLink to="/support" fullWidth>
              View support activity
            </ButtonLink>
          </div>
        </Panel>
        <TipList
          title="What happens next"
          tips={[
            { title: "We review your request", body: "The team reads your goals and any files you shared." },
            { title: "We get in touch", body: `By email at ${r.contactEmail}${r.contactPhone ? ` or by phone on ${r.contactPhone}` : ""}.` },
            { title: "You decide", body: "Nothing starts until you agree the scope and price." },
          ]}
        />
      </div>
    </div>
  );
}
