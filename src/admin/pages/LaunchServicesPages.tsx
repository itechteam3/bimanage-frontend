import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { IconAlertTriangle, IconLock } from "@tabler/icons-react";
import { Button, Dialog, Field, SelectInput, Status, TextArea, TextInput } from "@/components/ui";
import { cn } from "@/lib/cn";
import { nairaExact } from "@/lib/format";
import { AdminPage, AdminName, Toolbar, SearchBox, FilterSelect, Records, Guidance, Pager, Section, Facts, Pill, ErrorBox, Loading, ReasonDialog, NotAllowedNote, dateTime, dateOnly, useDebounced, type Column } from "../components/AdminKit";
import { useAdminAction, useAdminMe, useAssignees, useCan, useLaunchRequest, useLaunchRequests, useLaunchSettings } from "../lib/hooks";
import type { FirstResponse, LaunchDetail, LaunchRow, LaunchStatus } from "../lib/types";
import { AttachmentPicker } from "@/components/attachments/AttachmentPicker";
import type { Attachment } from "@/lib/attachments";
import { adminUploadAttachment } from "../lib/api";

// Launch services queue (Start a Business, backend #129): CAC registration,
// custom domain and business set-up requests. First response target 48 hours.
// Every action answers with the updated request; 409 = not allowed in this status.

const TABS: Array<[string, string]> = [
  ["open", "Open"],
  ["submitted", "New"],
  ["awaiting_team", "Awaiting team"],
  ["awaiting_customer", "Awaiting customer"],
  ["quote_sent", "Quote sent"],
  ["processing", "In progress"],
  ["completed", "Completed"],
  ["unable_to_proceed", "Unable"],
  ["overdue", "Overdue"],
  ["all", "All"],
];
const TYPES: Array<[string, string]> = [
  ["", "Any service"],
  ["cac", "CAC registration"],
  ["domain", "Custom domain"],
  ["business_setup", "Business set-up"],
];
const ASSIGNED: Array<[string, string]> = [
  ["", "Anyone"],
  ["me", "Mine"],
  ["unassigned", "Unassigned"],
];
const STATUS_TONE: Record<LaunchStatus, "success" | "warning" | "danger" | "neutral" | "live"> = {
  submitted: "warning",
  awaiting_team: "neutral",
  awaiting_customer: "neutral",
  quote_sent: "warning",
  processing: "live",
  completed: "success",
  unable_to_proceed: "danger",
};
const LaunchPill = ({ status, label }: { status: LaunchStatus; label: string }) => <Status tone={STATUS_TONE[status] ?? "neutral"}>{label}</Status>;

// Which statuses each action may start from (mirrors the backend's rules).
const OPEN: LaunchStatus[] = ["submitted", "awaiting_team", "awaiting_customer", "quote_sent", "processing"];
const FROM = {
  requestInfo: OPEN,
  quote: ["submitted", "awaiting_team", "awaiting_customer", "quote_sent"] as LaunchStatus[],
  start: ["submitted", "awaiting_team", "awaiting_customer"] as LaunchStatus[],
  complete: ["processing"] as LaunchStatus[],
  unable: OPEN,
  message: OPEN,
};

export function ResponseBadge({ fr }: { fr: FirstResponse }) {
  if (fr.state === "overdue")
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-danger-bg px-2.5 py-0.5 text-label font-semibold text-danger">
        <IconAlertTriangle aria-hidden="true" className="size-3.5" /> Overdue (48h)
      </span>
    );
  if (fr.state === "on_track") {
    const hours = Math.max(0, Math.round((new Date(fr.dueAt).getTime() - Date.now()) / 3_600_000));
    return <Pill value="on_track" label={hours > 0 ? `${hours}h left` : "Due now"} />;
  }
  if (fr.state === "met") return <Pill value="met" label="Responded in time" />;
  if (fr.state === "late") return <Pill value="breached" label="Responded late" />;
  return <Pill value="closed" />;
}

function CacSetting() {
  const settings = useLaunchSettings();
  const can = useCan();
  const save = useAdminAction<{ cacEnabled: boolean }, { cacEnabled: boolean }>("PUT", () => "/admin/services/settings");
  const [confirm, setConfirm] = useState(false);
  const on = Boolean(settings.data?.cacEnabled);
  return (
    <Section title="CAC registration requests" actions={settings.data ? <Pill value={on ? "active" : "closed"} label={on ? "Open" : "Closed"} /> : null}>
      {settings.error ? (
        <ErrorBox error={settings.error} onRetry={() => void settings.refetch()} />
      ) : !settings.data ? (
        <Loading />
      ) : (
        <div className="flex flex-col gap-3">
          <p className="text-body-sm text-ink-secondary">{on ? "Businesses can request CAC registration from Start a Business." : "Businesses see CAC registration as opening soon and can't send requests yet."} Filing is done by an authorised agent.</p>
          {can("services.settings") ? (
            <Button variant={on ? "secondary" : "primary"} size="md" className="self-start" onClick={() => setConfirm(true)}>
              {on ? "Close CAC requests" : "Open CAC requests"}
            </Button>
          ) : (
            <NotAllowedNote>
              <IconLock aria-hidden="true" className="mr-1 inline size-4" /> Only an admin can open or close CAC registration requests.
            </NotAllowedNote>
          )}
        </div>
      )}
      <Dialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title={on ? "Close CAC registration requests?" : "Open CAC registration requests?"}
        description={on ? "Businesses won't be able to send new CAC requests. Requests already sent carry on." : "Businesses will be able to request CAC registration. Make sure the authorised agent is ready to file."}
        actions={
          <>
            <Button variant="secondary" onClick={() => setConfirm(false)} disabled={save.isPending}>
              Cancel
            </Button>
            <Button loading={save.isPending} loadingText="Saving…" onClick={() => save.mutate({ cacEnabled: !on }, { onSuccess: () => setConfirm(false) })}>
              {on ? "Close requests" : "Open requests"}
            </Button>
          </>
        }
      >
        {save.error ? <ErrorBox error={save.error} /> : null}
      </Dialog>
    </Section>
  );
}

export function LaunchQueuePage() {
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") || "open";
  const type = params.get("type") || "";
  const assigned = params.get("assigned") || "";
  const page = Number(params.get("page") || 1);
  const [q, setQ] = useState("");
  const query = useDebounced(q);
  const status = tab === "overdue" || tab === "all" ? "" : tab;
  const list = useLaunchRequests({ status, type, assigned, q: query, overdue: tab === "overdue" ? "true" : "", page, limit: 20 });
  const counts = list.data?.counts;
  const set = (next: Record<string, string>) => setParams(Object.fromEntries(Object.entries({ tab, type, assigned, ...next }).filter(([, v]) => v)), { replace: true });

  const cols: Column<LaunchRow>[] = [
    { key: "ref", label: "Reference", cell: (r) => r.requestNumber },
    { key: "service", label: "Service", cell: (r) => <span className="break-words">{r.serviceLabel}{r.domainName ? ` · ${r.domainName}` : ""}</span> },
    { key: "biz", label: "Business", cell: (r) => <span className="break-words">{r.businessName}</span> },
    { key: "status", label: "Status", cell: (r) => <LaunchPill status={r.status} label={r.statusLabel} /> },
    { key: "owner", label: "Owner", cell: (r) => (r.assignedTo?.name ? <AdminName name={r.assignedTo.name} avatar={r.assignedTo.avatar} small /> : <span className="text-ink-muted">Unassigned</span>), desktopOnly: true },
    { key: "response", label: "First response", cell: (r) => (
      <span className="inline-flex flex-wrap items-center justify-end gap-1 lg:justify-start">
        <ResponseBadge fr={r.firstResponse} />
        {r.refundOwed && <Pill value="pending" label="Refund owed" />}
      </span>
    ) },
  ];
  return (
    <AdminPage title="Launch services" intro="CAC registration, custom domain and business set-up requests from Start a Business. Respond within 48 hours.">
      <div role="tablist" aria-label="Status" className="flex gap-1 overflow-x-auto pb-1">
        {TABS.map(([v, l]) => {
          const n = counts ? (v === "overdue" ? counts.overdue : counts[v as keyof typeof counts]) : undefined;
          return (
            <button key={v} role="tab" type="button" aria-selected={tab === v} onClick={() => set({ tab: v, page: "" })} className={cn("flex h-10 shrink-0 items-center gap-2 rounded-lg px-3 text-body-sm font-semibold", tab === v ? "bg-surface-tonal text-ink-brand" : "text-ink-secondary hover:bg-surface-pale", v === "overdue" && n ? "text-danger" : "")}>
              {l}
              {n != null && <span className="rounded-full bg-surface-card px-2 text-label">{n}</span>}
            </button>
          );
        })}
      </div>
      <Toolbar>
        <SearchBox value={q} onChange={setQ} placeholder="Search reference, business, email or domain" />
        <FilterSelect label="Service" value={type} onChange={(v) => set({ type: v, page: "" })} options={TYPES} />
        <FilterSelect label="Owner" value={assigned} onChange={(v) => set({ assigned: v, page: "" })} options={ASSIGNED} />
      </Toolbar>
      <Records
        title="Service requests"
        subtitle="Oldest first, so nothing waits too long."
        columns={cols}
        rows={list.data?.requests}
        rowKey={(r) => r._id}
        rowLink={(r) => `/admin/services/requests/${r._id}`}
        loading={list.isPending}
        error={list.error}
        onRetry={() => void list.refetch()}
        empty={tab === "overdue" ? "Nothing is overdue." : "No requests here."}
        footer={list.data && <Pager page={list.data.page} totalPages={list.data.totalPages} onPage={(p) => set({ page: String(p) })} />}
        side={
          <div className="flex min-w-0 flex-col gap-5">
            <Guidance title="Launch service rules" rules={["First response within 48 hours: a message, a request for information, a quote or starting work.", "Fees come only from a quote. The customer pays with Paystack before work starts.", "Domains are always registered in the customer's name. Internal notes are never shown to them."]} />
            <CacSetting />
          </div>
        }
      />
    </AdminPage>
  );
}

// ── Detail ───────────────────────────────────────────────────────────────

const ENTITY: Record<string, string> = { business_name: "Business name", limited_company: "Private company", incorporated_trustees: "Incorporated trustees" };
const EVENT: Record<string, string> = {
  submitted: "Request submitted",
  status: "Status",
  message: "Message",
  info_requested: "Information requested",
  quote_sent: "Quote sent",
  quote_declined: "Quote declined",
  payment: "Payment",
  note: "Internal note",
  assigned: "Assignment",
  refund_owed: "Refund owed",
  refund_settled: "Refund settled",
  domain_updated: "Domain updated",
};

function Timeline({ d }: { d: LaunchDetail }) {
  return (
    <ol className="flex flex-col gap-3">
      {[...d.timeline].reverse().map((e) => (
        <li key={e._id} className={cn("min-w-0 rounded-lg p-3", e.internal ? "border border-dashed border-line-strong bg-surface-card" : e.by === "team" ? "ml-0 bg-surface-tonal md:ml-6" : "mr-0 bg-surface-pale md:mr-6")}>
          <p className="flex flex-wrap items-center gap-2 text-body-sm text-ink-secondary">
            <span className="font-semibold text-ink-strong">{e.type === "status" && e.statusLabel ? `Status: ${e.statusLabel}` : EVENT[e.type] ?? e.type}</span>
            {e.internal && <Pill value="draft" label="Internal" />}
            <span>
              {e.by === "customer" ? e.actorName || "Customer" : e.by === "team" ? e.actorName || "BiManage team" : "BiManage"} · {dateTime(e.at)}
            </span>
          </p>
          {e.message && <p className="mt-1 whitespace-pre-wrap break-words text-body-lg text-ink-strong">{e.message}</p>}
          {e.amount != null && <p className="mt-1 text-body-lg font-semibold text-ink-strong">{nairaExact(e.amount)}{e.reference ? ` · ${e.reference}` : ""}</p>}
          {e.documents.length > 0 && <p className="mt-1 text-body-sm text-ink-secondary">Documents: {e.documents.join(", ")}</p>}
          {e.attachments.map((a, i) => (
            <a key={i} href={a.url} target="_blank" rel="noreferrer noopener" className="mr-3 text-body-sm font-semibold text-ink-brand underline">
              {a.name || `Attachment ${i + 1}`}
            </a>
          ))}
        </li>
      ))}
    </ol>
  );
}

function RequestFacts({ d }: { d: LaunchDetail }) {
  const user = d.user && typeof d.user === "object" ? d.user : null;
  return (
    <Section title="The request">
      <Facts
        rows={[
          ["Business", d.businessName],
          ["Contact", `${d.contactEmail}${d.contactPhone ? ` · ${d.contactPhone}` : ""}`],
          ["Customer", user ? <Link key="u" to={`/admin/users/${user._id}`} className="font-semibold text-ink-brand">{user.name}</Link> : "None"],
          ["Received", dateTime(d.createdAt)],
          d.cac ? ["Registration type", ENTITY[d.cac.entityType || ""] ?? "Not chosen"] : null,
          d.cac ? ["Proposed names", d.cac.proposedNames.join(", ") || "None"] : null,
          d.cac?.natureOfBusiness ? ["Nature of business", d.cac.natureOfBusiness] : null,
          d.setup ? ["Help with", d.setup.needs.join(", ") || "Not specified"] : null,
        ]}
      />
      <h3 className="mt-4 text-caption font-semibold uppercase text-ink-muted">What they need</h3>
      <p className="mt-1 whitespace-pre-wrap break-words rounded-lg bg-surface-pale p-3 text-body-lg text-ink-strong">{d.description}</p>
      {d.attachments.map((f, i) => (
        <a key={i} href={f.url} target="_blank" rel="noreferrer noopener" className="mr-3 text-body-sm font-semibold text-ink-brand underline">
          {f.name || `File ${i + 1}`}
        </a>
      ))}
      {d.cac && <p className="mt-3 text-body-sm text-ink-secondary">{d.cac.note}</p>}
    </Section>
  );
}

const linesOf = (v: string) => v.split(/\n|,/).map((x) => x.trim()).filter(Boolean);
const toDate = (iso: string | null) => (iso ? iso.slice(0, 10) : "");

function DomainEditor({ d, onDone }: { d: LaunchDetail; onDone: (m: string) => void }) {
  const dom = d.domain!;
  const save = useAdminAction<Record<string, unknown>, LaunchDetail>("PUT", (v) => `/admin/services/requests/${v.id}/domain`);
  const [editing, setEditing] = useState(false);
  const [registrar, setRegistrar] = useState(dom.registrar);
  const [ns, setNs] = useState(dom.dns.nameservers.join("\n"));
  const [records, setRecords] = useState(dom.dns.records.map((r) => [r.type, r.host, r.value, r.ttl ?? ""].join(" ").trim()).join("\n"));
  const [notes, setNotes] = useState(dom.dns.notes);
  const [registeredAt, setRegisteredAt] = useState(toDate(dom.registeredAt));
  const [renewalDate, setRenewalDate] = useState(toDate(dom.renewalDate));
  const [problem, setProblem] = useState<string | null>(null);
  const submit = () => {
    setProblem(null);
    const parsed: Array<{ type: string; host: string; value: string; ttl: number | null }> = [];
    for (const line of records.split("\n").map((l) => l.trim()).filter(Boolean)) {
      const parts = line.split(/\s+/);
      const last = parts[parts.length - 1]!;
      const ttl = parts.length >= 4 && /^\d+$/.test(last) ? Number(parts.pop()) : null;
      const [type, host, ...rest] = parts;
      if (!type || !host || !rest.length) return setProblem(`"${line}" needs a type, host and value, like: CNAME shop cname.example.com`);
      parsed.push({ type: type.toUpperCase(), host, value: rest.join(" "), ttl });
    }
    save.mutate(
      { id: d._id, registrar: registrar.trim(), dns: { nameservers: linesOf(ns), records: parsed, notes: notes.trim() }, registeredAt: registeredAt || null, renewalDate: renewalDate || null },
      { onSuccess: () => (setEditing(false), onDone("Domain details saved. The customer can see them on their request.")) }
    );
  };
  return (
    <Section title="Domain record" actions={!editing && <Button size="md" variant="secondary" onClick={() => setEditing(true)}>Edit domain details</Button>}>
      {!editing ? (
        <div className="flex flex-col gap-3">
          <Facts
            rows={[
              ["Domain", dom.name],
              ["Request", dom.alreadyOwned ? "Already owned (connect or transfer)" : "New registration"],
              ["Owner", `${dom.owner.name || "Not given"}${dom.owner.email ? ` · ${dom.owner.email}` : ""}`],
              ["Registrar", dom.registrar || "Not set"],
              ["Registered", dom.registeredAt ? dateOnly(dom.registeredAt) : "Not set"],
              ["Renews", dom.renewalDate ? dateOnly(dom.renewalDate) : "Not set"],
              ["Nameservers", dom.dns.nameservers.join(", ") || "Not set"],
              ["DNS records", dom.dns.records.length ? <span key="r" className="font-mono text-body-sm">{dom.dns.records.map((r) => `${r.type} ${r.host} ${r.value}`).join("; ")}</span> : "None"],
              ["Renewal reminders", `30 days: ${dom.reminded30At ? dateOnly(dom.reminded30At) : "not sent"} · 7 days: ${dom.reminded7At ? dateOnly(dom.reminded7At) : "not sent"}`],
            ]}
          />
          <p className="text-body-sm text-ink-secondary">{dom.ownershipNote}</p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <Field label="Registrar">
            <TextInput value={registrar} maxLength={100} onChange={(e) => setRegistrar(e.target.value)} />
          </Field>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2">
            <Field label="Registered on">
              <TextInput type="date" value={registeredAt} onChange={(e) => setRegisteredAt(e.target.value)} />
            </Field>
            <Field label="Renewal date" hint="Reminders go out 30 and 7 days before.">
              <TextInput type="date" value={renewalDate} onChange={(e) => setRenewalDate(e.target.value)} />
            </Field>
          </div>
          <Field label="Nameservers (one per line)">
            <TextArea rows={3} value={ns} onChange={(e) => setNs(e.target.value)} />
          </Field>
          <Field label="DNS records (one per line: TYPE host value [ttl])">
            <TextArea rows={4} value={records} onChange={(e) => setRecords(e.target.value)} placeholder="CNAME shop cname.example.com 3600" />
          </Field>
          <Field label="DNS notes">
            <TextArea rows={2} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
          {problem && <p role="alert" className="rounded-lg bg-danger-bg px-4 py-3 text-body-sm text-danger">{problem}</p>}
          {save.error ? <ErrorBox error={save.error} /> : null}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={() => setEditing(false)} disabled={save.isPending}>
              Cancel
            </Button>
            <Button loading={save.isPending} onClick={submit}>
              Save domain details
            </Button>
          </div>
        </div>
      )}
    </Section>
  );
}

function QuoteDialog({ d, open, onClose, onDone }: { d: LaunchDetail; open: boolean; onClose: () => void; onDone: (m: string) => void }) {
  const send = useAdminAction<{ items: Array<{ description: string; amount: number }>; note?: string }, LaunchDetail>("POST", (v) => `/admin/services/requests/${v.id}/quote`);
  const [items, setItems] = useState<Array<{ description: string; amount: string }>>([{ description: "", amount: "" }]);
  const [note, setNote] = useState("");
  const parsed = items.map((i) => ({ description: i.description.trim(), amount: Number(i.amount.replace(/[,\s₦]/g, "")) }));
  const valid = parsed.length > 0 && parsed.every((i) => i.description.length >= 2 && i.amount >= 1);
  const total = parsed.reduce((n, i) => n + (Number.isFinite(i.amount) ? i.amount : 0), 0);
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={d.quote?.status === "sent" ? "Send a new quote" : "Send a quote"}
      description="The customer is notified and can pay with Paystack or decline. A new quote replaces any unpaid one."
      actions={
        <>
          <Button variant="secondary" onClick={onClose} disabled={send.isPending}>
            Cancel
          </Button>
          <Button disabled={!valid} loading={send.isPending} loadingText="Sending…" onClick={() => send.mutate({ id: d._id, items: parsed, ...(note.trim() ? { note: note.trim() } : {}) }, { onSuccess: () => (onClose(), onDone("Quote sent. The customer has been notified.")) })}>
            Send quote ({nairaExact(total)})
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {items.map((it, i) => (
          <div key={i} className="grid grid-cols-[minmax(0,1fr)] gap-2 rounded-lg bg-surface-pale p-3 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto] md:items-end">
            <Field label={`Line ${i + 1}: description`}>
              <TextInput value={it.description} maxLength={200} onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))} />
            </Field>
            <Field label={`Line ${i + 1}: amount (NGN)`}>
              <TextInput inputMode="decimal" value={it.amount} onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))} />
            </Field>
            {items.length > 1 && (
              <Button variant="secondary" size="md" onClick={() => setItems(items.filter((_, j) => j !== i))}>
                Remove
              </Button>
            )}
          </div>
        ))}
        {items.length < 20 && (
          <Button variant="secondary" size="md" className="self-start" onClick={() => setItems([...items, { description: "", amount: "" }])}>
            Add line
          </Button>
        )}
        <Field label="Note to the customer (optional)">
          <TextArea rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        {send.error ? <ErrorBox error={send.error} /> : null}
      </div>
    </Dialog>
  );
}

function RequestInfoDialog({ d, open, onClose, onDone }: { d: LaunchDetail; open: boolean; onClose: () => void; onDone: (m: string) => void }) {
  const ask = useAdminAction<{ message: string; documents: string[] }, LaunchDetail>("POST", (v) => `/admin/services/requests/${v.id}/request-info`);
  const [message, setMessage] = useState("");
  const [docs, setDocs] = useState("");
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Request information"
      description="The request moves to Awaiting customer. Their reply moves it back to you."
      actions={
        <>
          <Button variant="secondary" onClick={onClose} disabled={ask.isPending}>
            Cancel
          </Button>
          <Button disabled={message.trim().length < 5} loading={ask.isPending} loadingText="Sending…" onClick={() => ask.mutate({ id: d._id, message: message.trim(), documents: linesOf(docs) }, { onSuccess: () => (onClose(), onDone("Information requested. The customer has been notified.")) })}>
            Send request
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Field label="What do you need from the customer?" hint={message.trim().length < 5 ? "At least 5 characters." : undefined}>
          <TextArea rows={4} maxLength={2000} value={message} onChange={(e) => setMessage(e.target.value)} />
        </Field>
        <Field label="Documents to send (one per line, optional)">
          <TextArea rows={3} value={docs} onChange={(e) => setDocs(e.target.value)} placeholder={"Valid ID of each director\nProof of address"} />
        </Field>
        {ask.error ? <ErrorBox error={ask.error} /> : null}
      </div>
    </Dialog>
  );
}

function StepDialog({ open, onClose, title, description, confirm, pending, error, onConfirm }: { open: boolean; onClose: () => void; title: string; description: string; confirm: string; pending: boolean; error: unknown; onConfirm: (message: string) => void }) {
  const [message, setMessage] = useState("");
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      actions={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button loading={pending} loadingText="Saving…" onClick={() => onConfirm(message.trim())}>
            {confirm}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Field label="Message to the customer (optional)">
          <TextArea rows={3} maxLength={2000} value={message} onChange={(e) => setMessage(e.target.value)} />
        </Field>
        {error ? <ErrorBox error={error} /> : null}
      </div>
    </Dialog>
  );
}

export function LaunchRequestPage() {
  const { id = "" } = useParams();
  const r = useLaunchRequest(id);
  const me = useAdminMe().data;
  const can = useCan();
  const assignees = useAssignees();
  const [done, setDone] = useState<string | null>(null);
  const [dialog, setDialog] = useState<null | "info" | "quote" | "start" | "complete" | "unable">(null);
  const [message, setMessage] = useState("");
  const [note, setNote] = useState("");
  const assign = useAdminAction<{ adminId: string | null }, LaunchDetail>("PUT", (v) => `/admin/services/requests/${v.id}/assign`);
  const sendMessage = useAdminAction<{ message: string; attachments?: Attachment[] }, LaunchDetail>("POST", (v) => `/admin/services/requests/${v.id}/messages`);
  const [files, setFiles] = useState<Attachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const addNote = useAdminAction<{ note: string }, LaunchDetail>("POST", (v) => `/admin/services/requests/${v.id}/notes`);
  const start = useAdminAction<{ message?: string }, LaunchDetail>("POST", (v) => `/admin/services/requests/${v.id}/processing`);
  const complete = useAdminAction<{ message?: string }, LaunchDetail>("POST", (v) => `/admin/services/requests/${v.id}/complete`);
  const unable = useAdminAction<{ reason: string }, LaunchDetail>("POST", (v) => `/admin/services/requests/${v.id}/unable`);
  const settle = useAdminAction<{ refundId: string; note?: string }, LaunchDetail>("POST", (v) => `/admin/services/requests/${v.id}/refunds/${v.refundId}/settle`);
  if (r.error) return <ErrorBox error={r.error} onRetry={() => void r.refetch()} />;
  if (!r.data) return <Loading />;
  const d = r.data;
  const allowed = (from: LaunchStatus[]) => from.includes(d.status);
  const close = () => setDialog(null);
  const actionButtons: Array<[string, () => void, boolean, "primary" | "secondary" | "destructive"]> = [
    ["Send quote", () => setDialog("quote"), allowed(FROM.quote) && d.quote?.status !== "paid", "primary"],
    ["Request information", () => setDialog("info"), allowed(FROM.requestInfo), "secondary"],
    ["Start work (no fee)", () => setDialog("start"), allowed(FROM.start), "secondary"],
    ["Mark completed", () => setDialog("complete"), allowed(FROM.complete), "primary"],
    ["Unable to proceed", () => setDialog("unable"), allowed(FROM.unable), "destructive"],
  ];
  const visible = actionButtons.filter(([, , show]) => show);
  return (
    <AdminPage title={`${d.requestNumber}: ${d.serviceLabel}`}>
      <p className="-mt-3">
        <Link to="/admin/services/requests" className="text-body-sm font-semibold text-ink-brand">
          ← Launch services
        </Link>
      </p>
      {done && (
        <p className="rounded-lg bg-success-bg px-4 py-3 text-body-lg text-success" role="status">
          {done}
        </p>
      )}
      {d.firstResponse.overdue && (
        <p role="alert" className="flex items-center gap-2 rounded-lg bg-danger-bg px-4 py-3 text-body-lg text-danger">
          <IconAlertTriangle aria-hidden="true" className="size-5 shrink-0" /> No response for over 48 hours. Reply, request information or send a quote now.
        </p>
      )}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-5">
          <RequestFacts d={d} />
          {d.domain && <DomainEditor key={d.updatedAt} d={d} onDone={setDone} />}
          <Section title="Timeline">
            <Timeline d={d} />
          </Section>
          {allowed(FROM.message) && (
            <Section title="Message the customer">
              <div className="flex flex-col gap-3">
                <Field label="Message (the customer gets it by email and in the app)">
                  <TextArea rows={4} maxLength={5000} value={message} onChange={(e) => setMessage(e.target.value)} />
                </Field>
                <AttachmentPicker value={files} onChange={setFiles} onBusy={setUploading} label="Attach files" upload={adminUploadAttachment} />
                {sendMessage.error ? <ErrorBox error={sendMessage.error} /> : null}
                <Button className="self-end" disabled={!message.trim() || uploading} loading={sendMessage.isPending} onClick={() => sendMessage.mutate({ id, message: message.trim(), ...(files.length ? { attachments: files } : {}) }, { onSuccess: () => (setMessage(""), setFiles([]), setDone("Message sent. The customer has been notified.")) })}>
                  Send message
                </Button>
              </div>
            </Section>
          )}
          <Section title="Internal note">
            <div className="flex flex-col gap-3">
              <Field label="Note (BiManage team only, never shown to the customer)">
                <TextArea rows={3} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
              </Field>
              {addNote.error ? <ErrorBox error={addNote.error} /> : null}
              <Button variant="secondary" className="self-end" disabled={!note.trim()} loading={addNote.isPending} onClick={() => addNote.mutate({ id, note: note.trim() }, { onSuccess: () => (setNote(""), setDone("Note added.")) })}>
                Add note
              </Button>
            </div>
          </Section>
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          <Section title="Status">
            <Facts
              rows={[
                ["Status", <LaunchPill key="s" status={d.status} label={d.statusLabel} />],
                ["First response", <ResponseBadge key="f" fr={d.firstResponse} />],
                ["Due by", dateTime(d.firstResponse.dueAt)],
                d.firstResponse.respondedAt ? ["Responded", dateTime(d.firstResponse.respondedAt)] : null,
                d.completedAt ? ["Completed", dateTime(d.completedAt)] : null,
                d.unableReason ? ["Reason given", d.unableReason] : null,
              ]}
            />
            {visible.length > 0 ? (
              <div className="mt-4 flex flex-col gap-2">
                {visible.map(([label, onClick, , variant]) => (
                  <Button key={label} variant={variant} fullWidth onClick={onClick}>
                    {label}
                  </Button>
                ))}
              </div>
            ) : (
              <p className="mt-4 text-body-sm text-ink-secondary">This request is closed. No more actions are needed.</p>
            )}
          </Section>
          <Section title="Owner">
            <div className="text-body-lg text-ink-strong">{d.assignedTo?.name ? <AdminName name={d.assignedTo.name} email={d.assignedTo.email} avatar={d.assignedTo.avatar} /> : "Nobody yet"}</div>
            <div className="mt-3 flex flex-col gap-2">
              {me && d.assignedTo?._id !== me._id && (
                <Button variant="secondary" fullWidth loading={assign.isPending} onClick={() => assign.mutate({ id, adminId: me._id }, { onSuccess: () => setDone("The request is yours.") })}>
                  Take this request
                </Button>
              )}
              <Field label="Assign to">
                <SelectInput value={d.assignedTo?._id || ""} onChange={(e) => assign.mutate({ id, adminId: e.target.value || null }, { onSuccess: () => setDone("Owner updated.") })}>
                  <option value="">Nobody</option>
                  {(assignees.data || []).map((a) => (
                    <option key={a._id} value={a._id}>
                      {a.name}
                    </option>
                  ))}
                </SelectInput>
              </Field>
              {assign.error ? <ErrorBox error={assign.error} /> : null}
            </div>
          </Section>
          {d.infoRequest && (
            <Section title="Information requested">
              <p className="whitespace-pre-wrap text-body-lg text-ink-strong">{d.infoRequest.message}</p>
              {d.infoRequest.documents.length > 0 && <p className="mt-2 text-body-sm text-ink-secondary">Documents: {d.infoRequest.documents.join(", ")}</p>}
              <p className="mt-2 text-body-sm text-ink-muted">
                Asked {dateTime(d.infoRequest.requestedAt)} · {d.infoRequest.open ? "Waiting for the customer" : "Answered"}
              </p>
            </Section>
          )}
          {d.quote && (
            <Section title={`Quote (version ${d.quote.version})`} actions={<Pill value={d.quote.status === "paid" ? "completed" : d.quote.status === "sent" ? "pending" : "closed"} label={d.quote.status === "paid" ? "Paid" : d.quote.status === "sent" ? "Awaiting payment" : d.quote.status === "declined" ? "Declined" : "Withdrawn"} />}>
              <ul className="flex flex-col gap-1 text-body-lg">
                {d.quote.items.map((i, n) => (
                  <li key={n} className="flex justify-between gap-3">
                    <span className="min-w-0 break-words">{i.description}</span>
                    <span className="whitespace-nowrap">{nairaExact(i.amount)}</span>
                  </li>
                ))}
                <li className="mt-1 flex justify-between gap-3 border-t border-line-card pt-2 font-semibold">
                  <span>Total</span>
                  <span>{nairaExact(d.quote.total)}</span>
                </li>
              </ul>
              {d.quote.note && <p className="mt-2 text-body-sm text-ink-secondary">{d.quote.note}</p>}
              {d.quote.declinedReason && <p className="mt-2 text-body-sm text-ink-secondary">Declined: {d.quote.declinedReason}</p>}
              {d.quote.paymentReference && <p className="mt-2 text-body-sm text-ink-secondary">Paystack reference: {d.quote.paymentReference}</p>}
            </Section>
          )}
          {d.refunds.length > 0 && (
            <Section title="Refunds">
              <ul className="flex flex-col gap-3">
                {d.refunds.map((x) => (
                  <li key={x._id} className="rounded-lg bg-surface-pale p-3">
                    <p className="flex flex-wrap items-center justify-between gap-2 text-body-lg font-semibold text-ink-strong">
                      {nairaExact(x.amount)} <Pill value={x.status === "owed" ? "pending" : "completed"} label={x.status === "owed" ? "Owed" : "Settled"} />
                    </p>
                    <p className="mt-1 break-words text-body-sm text-ink-secondary">
                      {x.reference} · {x.reason.replace(/_/g, " ")} · {dateOnly(x.recordedAt)}
                    </p>
                    {x.status === "owed" &&
                      (can("money.manage") ? (
                        <Button size="md" variant="secondary" className="mt-2" loading={settle.isPending} onClick={() => settle.mutate({ id, refundId: x._id }, { onSuccess: () => setDone("Refund marked settled.") })}>
                          Mark refund settled
                        </Button>
                      ) : (
                        <p className="mt-2 text-body-sm text-ink-muted">Finance refunds this in Paystack, then marks it settled.</p>
                      ))}
                  </li>
                ))}
              </ul>
              {settle.error ? <div className="mt-3"><ErrorBox error={settle.error} /></div> : null}
            </Section>
          )}
        </div>
      </div>
      <QuoteDialog key={`q-${dialog === "quote"}`} d={d} open={dialog === "quote"} onClose={close} onDone={setDone} />
      <RequestInfoDialog key={`i-${dialog === "info"}`} d={d} open={dialog === "info"} onClose={close} onDone={setDone} />
      <StepDialog key={`s-${dialog === "start"}`} open={dialog === "start"} onClose={close} title="Start work without a fee?" description="Use this when the work is free. The customer is told work has started." confirm="Start work" pending={start.isPending} error={start.error} onConfirm={(m) => start.mutate({ id, ...(m ? { message: m } : {}) }, { onSuccess: () => (close(), setDone("Work started. The customer has been notified.")) })} />
      <StepDialog key={`c-${dialog === "complete"}`} open={dialog === "complete"} onClose={close} title="Mark this request completed?" description="The customer is told the request is complete." confirm="Mark completed" pending={complete.isPending} error={complete.error} onConfirm={(m) => complete.mutate({ id, ...(m ? { message: m } : {}) }, { onSuccess: () => (close(), setDone("Marked completed. The customer has been notified.")) })} />
      <ReasonDialog
        key={`u-${dialog === "unable"}`}
        open={dialog === "unable"}
        onClose={close}
        tone="danger"
        title="Unable to proceed?"
        description={d.quote?.status === "paid" ? "The quote was paid, so a refund is recorded as owed and Finance is told. No money moves here." : "The request closes and the customer sees your reason."}
        label="Reason for the customer"
        confirm="Close request"
        minLength={5}
        pending={unable.isPending}
        error={unable.error}
        onConfirm={(reason) => unable.mutate({ id, reason }, { onSuccess: () => (close(), setDone("Request closed. The customer has been notified.")) })}
      />
    </AdminPage>
  );
}

