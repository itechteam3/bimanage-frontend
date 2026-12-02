import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { IconArrowRight, IconCircleCheck, IconClock, IconFileText, IconInfoCircle, IconPaperclip, IconRocket, IconWorld } from "@tabler/icons-react";
import { Button, ButtonLink, Dialog, Field, SelectInput, Status, TextArea, TextInput, ListSkeleton } from "@/components/ui";
import { ErrorNote } from "@/components/feedback/ErrorNote";
import { AttachmentPicker } from "@/components/attachments/AttachmentPicker";
import { fieldErrors } from "@/lib/api/errorMessage";
import { ApiError } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useLeaveGuard } from "@/lib/nav/useLeaveGuard";
import { nairaExact, shortDate } from "@/lib/format";
import { cn } from "@/lib/cn";
import type { Attachment } from "@/lib/attachments";
import {
  DOMAIN_KINDS,
  ENTITY_TYPES,
  NEXT_STEP,
  SERVICE_NAMES,
  SETUP_NEEDS,
  SETUP_STAGES,
  entityLabel,
  paystackRedirect,
  statusTone,
  useCreateServiceRequest,
  useDeclineQuote,
  useMyServiceRequests,
  usePayQuote,
  useReplyServiceRequest,
  useServiceCatalog,
  useServiceRequest,
  useVerifyQuotePayment,
  type CacEntityType,
  type DomainKind,
  type NewServiceRequest,
  type ServiceRequestRow,
  type ServiceRequestView,
  type ServiceStatus,
  type ServiceType,
} from "@/lib/services/api";

// "Start a Business" (Figma "Business Launch Hub", CAC registration and custom
// domain assistance): The BiManage team launch services. Fees only ever come from a
// quote the BiManage team sends; nothing is paid when a request is submitted.

const HUB = "/start-a-business";
const OVERVIEW: Record<ServiceType, { to: string; label: string }> = {
  business_setup: { to: HUB, label: "Back to hub" },
  cac: { to: `${HUB}/cac`, label: "Back to CAC overview" },
  domain: { to: `${HUB}/domain`, label: "Back to domain assistance" },
};
const CRUMB: Record<ServiceType, string | null> = { business_setup: null, cac: "CAC Registration", domain: "Custom Domain Assistance" };
const RENEWAL_NOTE = "We'll remind you 30 days and 7 days before the domain is due for renewal.";
const AGENT_NOTE = "CAC registration is filed with the Corporate Affairs Commission by an authorised agent working with the BiManage team.";

// ── Building blocks ──────────────────────────────────────────────────────

function useIsOwner() {
  const { workspace } = useAuth();
  return !workspace || workspace.role === "owner";
}

/**
 * Requests can hold domain registrant details and quotes: only the owner and
 * team admins see them (the API enforces this too; security review L12).
 */
function useCanSeeRequests() {
  const { workspace } = useAuth();
  return !workspace || workspace.role === "owner" || workspace.role === "admin";
}

/** What other teammates see on a request page. */
function RequestsHidden() {
  return (
    <div className="flex flex-col gap-6">
      <Header crumbs={[["My requests"]]} title="Service requests" lead="Requests to the BiManage team can include domain owner details and quotes." action={<ButtonLink to={HUB}>Back to hub</ButtonLink>} />
      <p role="status" className="rounded-xl bg-surface-tint-blue px-4 py-3 text-body-sm text-ink-strong">
        Only the business owner or an admin can see service requests. Ask them for an update.
      </p>
    </div>
  );
}

/** "My requests" in a page header, for those who can see requests. */
function MyRequestsLink() {
  return useCanSeeRequests() ? <ButtonLink to="/services/requests">My requests</ButtonLink> : null;
}

/** In-page crumb, title, lead and the main action (Figma page header). */
function Header({ crumbs, title, lead, action }: { crumbs?: Array<[string, string?]>; title: string; lead: ReactNode; action?: ReactNode }) {
  const trail: Array<[string, string?]> = [["Workspace", "/dashboard"], ["Start a Business", HUB], ...(crumbs ?? [])];
  return (
    <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
      <div className="min-w-0">
        <nav aria-label="Breadcrumb" className="hidden text-caption text-ink-secondary lg:block">
          {trail.map(([label, to], i) => (
            <span key={label}>
              {i > 0 && <span className="mx-1.5">/</span>}
              {to && i < trail.length - 1 ? (
                <Link to={to} className="hover:underline">
                  {label}
                </Link>
              ) : (
                label
              )}
            </span>
          ))}
        </nav>
        <h1 className="text-title-lg text-ink-strong lg:mt-2 lg:text-page-title">{title}</h1>
        <p className="mt-2 text-body-sm text-ink-muted">{lead}</p>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

const Eyebrow = ({ children }: { children: ReactNode }) => <p className="text-caption font-semibold uppercase tracking-wide text-accent-teal">{children}</p>;
const Tag = ({ children, tone = "green" }: { children: ReactNode; tone?: "green" | "blue" }) => (
  <span className={cn("inline-flex w-fit rounded-full px-2.5 py-1 text-label font-semibold uppercase", tone === "green" ? "bg-success-bg text-accent-teal" : "bg-surface-tint-blue text-ink-brand")}>{children}</span>
);

/** Pale hero band with a white side card. */
function Hero({ eyebrow, title, children, action, aside }: { eyebrow: string; title: string; children: ReactNode; action?: ReactNode; aside?: { title: string; body: ReactNode } }) {
  return (
    <section className="grid grid-cols-[minmax(0,1fr)] gap-5 rounded-2xl bg-surface-tint-blue p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,18.75rem)] lg:items-center lg:p-6">
      <div className="min-w-0">
        <Eyebrow>{eyebrow}</Eyebrow>
        <h2 className="mt-2 text-title-md text-ink-strong lg:text-title-lg">{title}</h2>
        <p className="mt-3 text-body-sm text-ink-muted">{children}</p>
        {action && <div className="mt-4">{action}</div>}
      </div>
      {aside && (
        <div className="hidden rounded-xl bg-surface-card p-4 lg:block">
          <h3 className="text-body-lg font-semibold text-ink-brand">{aside.title}</h3>
          <p className="mt-2 text-caption text-ink-muted">{aside.body}</p>
        </div>
      )}
    </section>
  );
}

function ServiceCard({ tag, tagTone, title, body, to, linkLabel, note }: { tag: string; tagTone?: "green" | "blue"; title: string; body: ReactNode; to?: string; linkLabel: string; note?: ReactNode }) {
  return (
    <li className="flex min-w-0 flex-col gap-3 rounded-2xl border border-line-card bg-surface-card p-5 shadow-card">
      <Tag tone={tagTone}>{tag}</Tag>
      <h3 className="text-title-sm text-ink-strong">{title}</h3>
      <p className="text-body-sm text-ink-muted">{body}</p>
      {note && <p className="text-caption text-ink-secondary">{note}</p>}
      {to ? (
        <Link to={to} className="mt-auto inline-flex w-fit items-center gap-1 text-body-sm font-semibold text-ink-brand hover:underline">
          {linkLabel} <IconArrowRight aria-hidden="true" className="size-4" />
        </Link>
      ) : (
        <p className="mt-auto text-body-sm font-semibold text-ink-brand">{linkLabel}</p>
      )}
    </li>
  );
}

function Steps({ title, steps, tags }: { title: string; steps: Array<[string, string]>; tags?: string[] }) {
  return (
    <section aria-label={title} className="flex flex-col gap-4">
      <h2 className="text-title-sm text-ink-strong lg:text-section-title">{title}</h2>
      <ol className="grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-3">
        {steps.map(([t, b], i) => (
          <li key={t} className="min-w-0 rounded-xl border border-line-card bg-surface-card p-4">
            <p className="text-caption font-semibold uppercase text-accent-teal">
              {String(i + 1).padStart(2, "0")}
              {tags?.[i] ? ` · ${tags[i]}` : ""}
            </p>
            <h3 className="mt-2 text-body-lg font-semibold text-ink-strong">{t}</h3>
            <p className="mt-1 text-body-sm text-ink-muted">{b}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

const StatusPill = ({ status, label }: { status: ServiceStatus; label: string }) => <Status tone={statusTone(status)}>{label}</Status>;

/** "Your service requests": the latest requests (of one type), or an empty box. */
function RequestsStrip({ title, body, type, emptyTitle, emptyBody }: { title: string; body: string; type?: ServiceType; emptyTitle: string; emptyBody: string }) {
  const canSee = useCanSeeRequests();
  const list = useMyServiceRequests("", canSee);
  const rows = (list.data?.requests ?? []).filter((r) => !type || r.serviceType === type).slice(0, 3);
  if (!canSee) return null;
  return (
    <section aria-label={title} className="flex flex-col gap-4 rounded-2xl border border-line-card bg-surface-card p-5 shadow-card md:flex-row md:items-start md:justify-between">
      <div className="min-w-0 md:max-w-[60%]">
        <h2 className="text-title-sm text-ink-strong">{title}</h2>
        <p className="mt-1 text-body-sm text-ink-muted">{body}</p>
        {rows.length > 0 && (
          <Link to="/services/requests" className="mt-3 inline-flex items-center gap-1 text-body-sm font-semibold text-ink-brand hover:underline">
            View all requests <IconArrowRight aria-hidden="true" className="size-4" />
          </Link>
        )}
      </div>
      {list.isPending ? (
        <ListSkeleton rows={1} />
      ) : rows.length === 0 ? (
        <div className="rounded-xl bg-surface-tint-blue px-4 py-3 md:w-72">
          <p className="text-body-sm font-semibold text-ink-brand">{emptyTitle}</p>
          <p className="mt-1 text-caption text-ink-muted">{emptyBody}</p>
        </div>
      ) : (
        <ul className="flex min-w-0 flex-col gap-2 md:w-80">
          {rows.map((r) => (
            <li key={r._id}>
              <Link to={`/services/requests/${r._id}`} className="flex flex-col gap-1 rounded-xl bg-surface-pale px-4 py-3 hover:bg-surface-tonal">
                <span className="flex flex-wrap items-center justify-between gap-2 text-body-sm font-semibold text-ink-strong">
                  {r.requestNumber}
                  <StatusPill status={r.status} label={r.statusLabel} />
                </span>
                <span className="break-words text-caption text-ink-muted">{r.domainName || SERVICE_NAMES[r.serviceType]}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// ── Launch Hub ───────────────────────────────────────────────────────────

export function LaunchHubPage() {
  const catalog = useServiceCatalog();
  const cac = catalog.data?.services.find((s) => s.type === "cac");
  const cacOpen = cac ? cac.available : true;
  return (
    <div className="flex flex-col gap-8">
      <Header title="Business Launch Hub" lead="Get practical support to start, organise and grow your business." action={<MyRequestsLink />} />
      <Hero
        eyebrow="BiManage team · Business services"
        title="Build your business with the right support"
        action={
          <a href="#services" className="inline-flex h-control-md items-center rounded-lg bg-brand-navy px-5 text-action text-ink-on-brand">
            Explore business services
          </a>
        }
        aside={{ title: "You don't have to figure it out alone.", body: "Tell us what you need. We'll review your request and explain the next steps before any service begins." }}
      >
        From your first business idea to getting your store ready, the BiManage team helps you take the next step with clear guidance from a real team.
      </Hero>
      <section id="services" aria-labelledby="services-title" className="flex scroll-mt-24 flex-col gap-4">
        <div>
          <h2 id="services-title" className="text-title-sm text-ink-strong lg:text-section-title">
            What can we help you with?
          </h2>
          <p className="mt-1 text-body-sm text-ink-muted">Choose a service. The BiManage team will guide you through the process.</p>
        </div>
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
          <ServiceCard tag="Manual service" title="Business setup assistance" body="Get help with establishing your business, shaping your plans and preparing your store." to={`${HUB}/setup`} linkLabel="Request assistance" />
          <ServiceCard
            tag={cacOpen ? "Manual service" : "Opening soon"}
            tagTone={cacOpen ? "green" : "blue"}
            title="CAC registration assistance"
            body="Get guidance with registering your business through the appropriate CAC process."
            note={cacOpen ? "Filed by an authorised agent working with the BiManage team." : cac?.unavailableMessage}
            to={`${HUB}/cac`}
            linkLabel={cacOpen ? "Explore service" : "Learn more"}
          />
          <ServiceCard tag="Manual service" title="Custom domain assistance" body="Get help obtaining a domain and connecting it to your BiManage online store." to={`${HUB}/domain`} linkLabel="Explore service" />
          <ServiceCard tag="Coming soon" tagTone="blue" title="International product sourcing" body="Connect with manufacturers and international suppliers as the sourcing hub develops." to="/source/international" linkLabel="Register your interest" />
        </ul>
      </section>
      <Steps
        title="A clear process from request to next steps"
        steps={[
          ["Tell us what you need", "Share your business stage and the support you're looking for."],
          ["The BiManage team reviews your request", "The team checks the details and follows up if anything is missing."],
          ["Agree on the next step", "You'll receive the scope, requirements and any applicable fee before proceeding."],
        ]}
      />
      <RequestsStrip title="Your service requests" body="Requests you submit will appear here, along with their latest status and updates from the BiManage team." emptyTitle="No active requests yet" emptyBody="Start with business setup assistance." />
    </div>
  );
}

// ── CAC and domain overviews ─────────────────────────────────────────────

export function CacOverviewPage() {
  const catalog = useServiceCatalog();
  const cac = catalog.data?.services.find((s) => s.type === "cac");
  const open = Boolean(cac?.available);
  const start = (type?: CacEntityType) => (open ? `${HUB}/cac/request${type ? `?type=${type}` : ""}` : undefined);
  return (
    <div className="flex flex-col gap-8">
      <Header crumbs={[["CAC Registration"]]} title="CAC registration assistance" lead="Get guided support with registering your business through CAC." action={<MyRequestsLink />} />
      {catalog.isPending ? (
        <ListSkeleton rows={2} />
      ) : (
        <>
          <Hero
            eyebrow="BiManage team · Manual CAC service"
            title="Register your business with confidence"
            action={open ? <ButtonLink to={`${HUB}/cac/request`}>Start CAC request</ButtonLink> : null}
            aside={{ title: "Clear steps. Human support.", body: "The BiManage team reviews your request and confirms requirements and fees before anything proceeds." }}
          >
            The BiManage team helps you understand the registration route, prepare the right details and submit a request for manual review. {AGENT_NOTE}
          </Hero>
          {!open && (
            <div role="status" className="flex items-start gap-3 rounded-xl bg-surface-tint-blue px-4 py-3 text-body-sm text-ink-strong">
              <IconClock aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-ink-brand" />
              <span>{cac?.unavailableMessage || "CAC business registration isn't open yet. We'll let you know as soon as it is."}</span>
            </div>
          )}
          <section aria-labelledby="cac-choose" className="flex flex-col gap-4">
            <div>
              <h2 id="cac-choose" className="text-title-sm text-ink-strong lg:text-section-title">
                Choose the registration support you need
              </h2>
              <p className="mt-1 text-body-sm text-ink-muted">Tell us what you're looking to register. The team will confirm the right route.</p>
            </div>
            <ul className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
              <ServiceCard tag="Manual service" title="Business name registration" body="Get help preparing a business name registration request." to={start("business_name")} linkLabel={open ? "Start request" : "Opening soon"} />
              <ServiceCard tag="Manual service" title="Company registration" body="Get guidance for a private company registration request." to={start("limited_company")} linkLabel={open ? "Start request" : "Opening soon"} />
              <ServiceCard tag="Manual service" title="Incorporated trustees" body="Register an association, NGO, church or club as incorporated trustees." to={start("incorporated_trustees")} linkLabel={open ? "Start request" : "Opening soon"} />
              <ServiceCard tag="Manual service" title="Not sure what you need?" body="Tell us about the business and the team will guide you." to={start()} linkLabel={open ? "Get guidance" : "Opening soon"} />
            </ul>
          </section>
        </>
      )}
      <Steps
        title="A clear process from request to approval"
        steps={[
          ["Tell us what you're registering", "Share your preferred name and basic business details."],
          ["The BiManage team reviews the details", "The team confirms the right route and required documents."],
          ["Approve the next step", "Review the scope and any fee before work begins."],
        ]}
      />
      <RequestsStrip type="cac" title="Your CAC requests" body="Track the latest status and updates for your CAC registration assistance requests." emptyTitle="No CAC requests yet" emptyBody="Start a request when you're ready to register." />
    </div>
  );
}

export function DomainOverviewPage() {
  const start = (kind: DomainKind) => `${HUB}/domain/request?kind=${kind}`;
  return (
    <div className="flex flex-col gap-8">
      <Header crumbs={[["Custom Domain Assistance"]]} title="Custom domain assistance" lead="Get help choosing, registering or connecting a domain for your business." action={<MyRequestsLink />} />
      <Hero
        eyebrow="BiManage team · Manual domain service"
        title="Give your business a domain of its own"
        action={<ButtonLink to={`${HUB}/domain/request`}>Request domain assistance</ButtonLink>}
        aside={{ title: "Clear steps. Human support.", body: "The BiManage team checks the domain details, confirms availability and shares the cost before anything proceeds." }}
      >
        The BiManage team helps you check your preferred domain, arrange registration or connect a domain you already own. The domain is registered in your name or your business's name, so you always keep ownership.
      </Hero>
      <section aria-labelledby="domain-choose" className="flex flex-col gap-4">
        <div>
          <h2 id="domain-choose" className="text-title-sm text-ink-strong lg:text-section-title">
            Choose the domain support you need
          </h2>
          <p className="mt-1 text-body-sm text-ink-muted">Choose a service or tell us what you need help with.</p>
        </div>
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
          <ServiceCard tag="Manual service" title="Register a new domain" body="Find and register a suitable domain for your business." to={start("register")} linkLabel="Start request" />
          <ServiceCard tag="Manual service" title="Connect an existing domain" body="Get help connecting a domain you already own to your BiManage store or website." to={start("connect")} linkLabel="Start request" />
          <ServiceCard tag="Manual service" title="Transfer a domain" body="Transfer an existing domain to another provider." to={start("transfer")} linkLabel="Request guidance" />
          <ServiceCard tag="Manual service" title="Need help choosing?" body="Share what you are trying to achieve and the team will recommend the right route." to={start("unsure")} linkLabel="Get guidance" />
        </ul>
      </section>
      <Steps
        title="A clear process from request to connection"
        steps={[
          ["Tell us the domain you want", "Share your preferred domain and how you plan to use it."],
          ["We check the domain details", "The team checks availability and confirms the setup requirements."],
          ["Approve the cost and next step", "Review the domain cost and connection plan before work begins."],
        ]}
      />
      <RequestsStrip type="domain" title="Your domain requests" body="Track progress and updates for your domain assistance requests." emptyTitle="No domain requests yet" emptyBody="Submit a request when you're ready to get started." />
    </div>
  );
}

// ── Request forms ────────────────────────────────────────────────────────

/** Toggle chips: one choice (radio) or several (checkbox). */
function Chips<T extends string>({ label, options, value, onChange, multiple, error }: { label: string; options: Array<[T, string]>; value: T[]; onChange: (next: T[]) => void; multiple?: boolean; error?: string }) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className="text-field-label uppercase text-ink-brand lg:text-ink-secondary">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map(([v, l]) => {
          const on = value.includes(v);
          return (
            <label key={v} className={cn("flex min-h-10 cursor-pointer items-center rounded-lg px-3 py-2 text-body-sm font-medium transition-colors has-[:focus-visible]:shadow-focus", on ? "bg-brand-navy text-ink-on-brand" : "bg-surface-tint-blue text-ink-brand hover:bg-surface-tonal")}>
              <input
                type={multiple ? "checkbox" : "radio"}
                name={label}
                className="sr-only"
                checked={on}
                onChange={() => onChange(multiple ? (on ? value.filter((x) => x !== v) : [...value, v]) : [v])}
              />
              {l}
            </label>
          );
        })}
      </div>
      {error && <p className="text-body-sm text-danger">{error}</p>}
    </fieldset>
  );
}

function FormIntro({ eyebrow, title, body, asideTitle, asideBody }: { eyebrow: string; title: string; body: string; asideTitle: string; asideBody: string }) {
  return (
    <section className="grid grid-cols-[minmax(0,1fr)] gap-4 rounded-2xl border border-line-card bg-surface-card p-5 shadow-card lg:grid-cols-[minmax(0,1fr)_minmax(0,16.25rem)] lg:items-center">
      <div className="min-w-0">
        <Eyebrow>{eyebrow}</Eyebrow>
        <h2 className="mt-2 text-title-md text-ink-strong">{title}</h2>
        <p className="mt-2 text-body-sm text-ink-muted">{body}</p>
      </div>
      <div className="rounded-xl bg-surface-tint-blue px-4 py-3">
        <p className="text-body-sm font-semibold text-ink-brand">{asideTitle}</p>
        <p className="mt-1 text-caption text-ink-muted">{asideBody}</p>
      </div>
    </section>
  );
}

function NextSteps({ steps, callout }: { steps: Array<[string, string]>; callout: { title: string; body: string } }) {
  return (
    <aside aria-label="What happens next?" className="flex min-w-0 flex-col gap-3 self-start rounded-2xl border border-line-card bg-surface-card p-5 shadow-card">
      <h2 className="text-title-sm text-ink-strong">What happens next?</h2>
      <ol className="flex flex-col gap-3">
        {steps.map(([t, b], i) => (
          <li key={t} className="rounded-xl border border-line-card p-4">
            <p className="text-caption font-semibold text-accent-teal">{String(i + 1).padStart(2, "0")}</p>
            <h3 className="mt-1 text-body-lg font-semibold text-ink-strong">{t}</h3>
            <p className="mt-1 text-body-sm text-ink-muted">{b}</p>
          </li>
        ))}
      </ol>
      <div className="rounded-xl bg-success-bg px-4 py-3">
        <p className="text-body-sm font-semibold text-ink-brand">{callout.title}</p>
        <p className="mt-1 text-caption text-ink-secondary">{callout.body}</p>
      </div>
    </aside>
  );
}

type Errors = Record<string, string | undefined>;

/**
 * The parts every request form shares: contact details, attachments, sending,
 * and server errors placed on the right field ({ message, field, errors }).
 */
function useRequestForm(fields: string[]) {
  const navigate = useNavigate();
  const create = useCreateServiceRequest();
  const catalog = useServiceCatalog();
  const [contactEmail, setContactEmail] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [files, setFiles] = useState<Attachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<unknown>(null);
  const [dirty, setDirty] = useState(false);
  const [sent, setSent] = useState(false);
  const guard = useLeaveGuard(dirty && !sent);
  const all = [...fields, "contactEmail", "contactPhone", "attachments", "description"];

  const submit = async (body: NewServiceRequest, local: Errors) => {
    setFormError(null);
    if (contactEmail.trim() && !/^\S+@\S+\.\S+$/.test(contactEmail.trim())) local.contactEmail = "Enter a valid email address.";
    const clean = Object.fromEntries(Object.entries(local).filter(([, v]) => v)) as Errors;
    setErrors(clean);
    if (Object.keys(clean).length) return;
    try {
      const res = await create.mutateAsync({
        ...body,
        ...(contactEmail.trim() ? { contactEmail: contactEmail.trim() } : {}),
        ...(contactPhone.trim() ? { contactPhone: contactPhone.trim() } : {}),
        ...(files.length ? { attachments: files } : {}),
      });
      setSent(true);
      guard.allow();
      navigate(`/services/requests/${res.request._id}/submitted`);
    } catch (err) {
      if (err instanceof ApiError && err.data.code === "CAC_UNAVAILABLE") void catalog.refetch();
      const found = fieldErrors(err, all);
      if (Object.keys(found).length) setErrors(found);
      else setFormError(err);
    }
  };

  const contact = (
    <>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
        <Field label="Email address" hint="Leave blank to use your account email." error={errors.contactEmail}>
          <TextInput type="email" autoComplete="email" placeholder="Use your account email" value={contactEmail} onChange={(e) => (setContactEmail(e.target.value), setDirty(true))} />
        </Field>
        <Field label="Phone number" hint="Optional." error={errors.contactPhone}>
          <TextInput type="tel" autoComplete="tel" maxLength={30} placeholder="Add a contact number" value={contactPhone} onChange={(e) => (setContactPhone(e.target.value), setDirty(true))} />
        </Field>
      </div>
      <div>
        <AttachmentPicker label="Supporting files (optional)" value={files} onChange={(f) => (setFiles(f), setDirty(true))} onBusy={setUploading} />
        {errors.attachments && <p className="mt-1 text-body-sm text-danger">{errors.attachments}</p>}
      </div>
    </>
  );
  return { submit, contact, errors, setErrors, formError, pending: create.isPending, uploading, touch: () => setDirty(true), guard };
}

function OwnerOnlyNote() {
  return (
    <div role="note" className="flex items-start gap-3 rounded-xl bg-surface-tint-blue px-4 py-3 text-body-sm text-ink-strong">
      <IconInfoCircle aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-ink-brand" />
      <span>Only the business owner can send a service request. Ask the owner to send it from their account.</span>
    </div>
  );
}

function SubmitRow({ label, pending, disabled, note }: { label: string; pending: boolean; disabled: boolean; note: string }) {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-caption text-ink-muted">{note}</p>
      <Button type="submit" className="md:self-start md:px-10" loading={pending} loadingText="Sending…" disabled={disabled}>
        {label}
      </Button>
    </div>
  );
}

const descriptionError = (v: string) => (v.trim().length < 10 ? "Tell us a little more about what you need (at least 10 characters)." : undefined);
const withLines = (lines: Array<string | false | null | undefined>, text: string) => [...lines.filter(Boolean), lines.some(Boolean) ? "" : null, text.trim()].filter((l) => l !== null).join("\n");

export function SetupRequestPage() {
  const owner = useIsOwner();
  const [name, setName] = useState("");
  const [stage, setStage] = useState("");
  const [needs, setNeeds] = useState<string[]>([]);
  const [text, setText] = useState("");
  const f = useRequestForm(["setup.needs"]);
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const stageLabel = SETUP_STAGES.find(([v]) => v === stage)?.[1];
    void f.submit(
      { serviceType: "business_setup", description: withLines([name.trim() && `Business name: ${name.trim()}`, stageLabel && `Stage: ${stageLabel}`], text), setup: { needs } },
      { description: descriptionError(text) }
    );
  };
  return (
    <div className="flex flex-col gap-6">
      {f.guard.dialog}
      <Header title="Business setup assistance" lead="Tell us what you're building and where you need a hand." action={<ButtonLink to={HUB}>Back to hub</ButtonLink>} />
      <FormIntro eyebrow="BiManage team / Manual service" title="Let's get your business moving." body="Share a few details so the BiManage team can understand your needs and recommend the right next step." asideTitle="No commitment yet" asideBody="We'll confirm the scope and any service fee before you decide to proceed." />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]">
        <form noValidate onSubmit={onSubmit} className="flex min-w-0 flex-col gap-5 rounded-2xl border border-line-card bg-surface-card p-5 shadow-card lg:p-6">
          <div>
            <h2 className="text-title-sm text-ink-strong">Tell us about your business</h2>
            <p className="mt-1 text-caption text-ink-muted">Fields marked optional can be left blank if you're still at the idea stage.</p>
          </div>
          {!owner && <OwnerOnlyNote />}
          <Field label="Business name (optional)">
            <TextInput maxLength={120} placeholder="Enter your business name" value={name} onChange={(e) => (setName(e.target.value), f.touch())} />
          </Field>
          <Field label="Where are you in your business journey?">
            <SelectInput value={stage} onChange={(e) => (setStage(e.target.value), f.touch())}>
              <option value="">Select your current stage</option>
              {SETUP_STAGES.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </SelectInput>
          </Field>
          <Chips label="What would you like help with?" multiple options={SETUP_NEEDS.map((n) => [n, n] as [string, string])} value={needs} onChange={(n) => (setNeeds(n), f.touch())} error={f.errors["setup.needs"]} />
          <Field label="Tell us a little more" required error={f.errors.description}>
            <TextArea rows={5} maxLength={5000} placeholder="Describe your business idea, goals or the support you need…" value={text} onChange={(e) => (setText(e.target.value), f.touch())} />
          </Field>
          {f.contact}
          <ErrorNote error={f.formError} fallback="We couldn't send your request. Please try again." />
          <SubmitRow label="Submit assistance request" pending={f.pending} disabled={f.uploading || !owner} note="By submitting, you agree that the BiManage team may contact you about this request." />
        </form>
        <NextSteps
          steps={[
            ["Request received", "Your details are sent to the BiManage team."],
            ["Initial review", "We'll contact you if we need more information."],
            ["Your next steps", "We'll explain the recommended support, requirements and any fee."],
          ]}
          callout={{ title: "You're in control", body: "No service starts and no payment is taken until you've reviewed and approved the details." }}
        />
      </div>
    </div>
  );
}

export function CacRequestPage() {
  const owner = useIsOwner();
  const [params] = useSearchParams();
  const catalog = useServiceCatalog();
  const cac = catalog.data?.services.find((s) => s.type === "cac");
  const initial = ENTITY_TYPES.find(([v]) => v === params.get("type"))?.[0];
  const [entity, setEntity] = useState<CacEntityType[]>(initial ? [initial] : []);
  const [names, setNames] = useState<string[]>([""]);
  const [nature, setNature] = useState("");
  const [text, setText] = useState("");
  const f = useRequestForm(["cac.entityType", "cac.proposedNames", "cac.proposedNames.0", "cac.proposedNames.1", "cac.proposedNames.2", "cac.natureOfBusiness", "serviceType"]);
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const proposed = names.map((n) => n.trim()).filter(Boolean);
    void f.submit(
      { serviceType: "cac", description: text.trim(), cac: { entityType: entity[0] as CacEntityType, proposedNames: proposed, ...(nature.trim() ? { natureOfBusiness: nature.trim() } : {}) } },
      {
        "cac.entityType": entity.length ? undefined : "Choose the type of registration.",
        "cac.proposedNames.0": proposed.length ? undefined : "Give at least one proposed business name.",
        description: descriptionError(text),
      }
    );
  };
  const nameError = (i: number) => f.errors[`cac.proposedNames.${i}`] || (i === 0 ? f.errors["cac.proposedNames"] : undefined);
  return (
    <div className="flex flex-col gap-6">
      {f.guard.dialog}
      <Header crumbs={[["CAC Registration", `${HUB}/cac`]]} title="CAC registration request" lead="Share the details needed for an initial review." action={<ButtonLink to={`${HUB}/cac`}>Back to CAC overview</ButtonLink>} />
      {catalog.isPending ? (
        <ListSkeleton rows={2} />
      ) : !cac?.available ? (
        <section aria-label="CAC registration isn't open yet" className="flex flex-col gap-3 rounded-2xl border border-line-card bg-surface-card p-5 shadow-card lg:p-8">
          <IconClock aria-hidden="true" className="size-8 text-ink-brand" />
          <h2 className="text-title-md text-ink-strong">CAC registration isn't open yet</h2>
          <p className="text-body-sm text-ink-muted">{cac?.unavailableMessage || "CAC business registration isn't open yet. We'll let you know as soon as it is."}</p>
          <div className="flex flex-wrap gap-3">
            <ButtonLink to={HUB}>Back to Start a Business</ButtonLink>
            <ButtonLink to={`${HUB}/setup`} variant="outlined">
              Ask for business setup help
            </ButtonLink>
          </div>
        </section>
      ) : (
        <>
          <FormIntro eyebrow="BiManage team / Manual CAC service" title="Let's get your registration started." body="Tell us what you're registering and the BiManage team will guide you through the manual process." asideTitle="No payment at submission" asideBody="We'll confirm eligibility, required documents and any service fee before you approve the next step." />
          <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]">
            <form noValidate onSubmit={onSubmit} className="flex min-w-0 flex-col gap-5 rounded-2xl border border-line-card bg-surface-card p-5 shadow-card lg:p-6">
              <div>
                <h2 className="text-title-sm text-ink-strong">Registration details</h2>
                <p className="mt-1 text-caption text-ink-muted">Use the names and details you want the team to review. Supporting documents can be provided after the initial check.</p>
              </div>
              {!owner && <OwnerOnlyNote />}
              <p className="rounded-xl bg-surface-pale px-4 py-3 text-caption text-ink-secondary">{cac.note || AGENT_NOTE}</p>
              <Chips
                label="Which registration support do you need?"
                options={ENTITY_TYPES.map(([v, l]) => [v, l] as [CacEntityType, string])}
                value={entity}
                onChange={(v) => (setEntity(v), f.touch())}
                error={f.errors["cac.entityType"]}
              />
              <p className="-mt-3 text-caption text-ink-muted">{entity[0] ? ENTITY_TYPES.find(([v]) => v === entity[0])?.[2] : "Not sure? Pick the closest one and the team will confirm the right route."}</p>
              {names.map((n, i) => (
                <Field key={i} label={i === 0 ? "Proposed business name" : `Alternative name ${i}`} required={i === 0} error={nameError(i)}>
                  <TextInput maxLength={120} placeholder={i === 0 ? "Enter your preferred business name" : "Another name, in case the first isn't available"} value={n} onChange={(e) => (setNames(names.map((x, j) => (j === i ? e.target.value : x))), f.touch())} />
                </Field>
              ))}
              {names.length < 3 && (
                <Button type="button" variant="secondary" size="md" className="self-start" onClick={() => setNames([...names, ""])}>
                  Add another name
                </Button>
              )}
              <Field label="Nature of business (optional)" error={f.errors["cac.natureOfBusiness"]}>
                <TextInput maxLength={500} placeholder="For example: fashion retail" value={nature} onChange={(e) => (setNature(e.target.value), f.touch())} />
              </Field>
              <Field label="Describe the business activity" required error={f.errors.description}>
                <TextArea rows={5} maxLength={5000} placeholder="Briefly explain what the business will do and who will own or direct it…" value={text} onChange={(e) => (setText(e.target.value), f.touch())} />
              </Field>
              {f.contact}
              {f.errors.serviceType && <p className="text-body-sm text-danger">{f.errors.serviceType}</p>}
              <ErrorNote error={f.formError} fallback="We couldn't send your request. Please try again." />
              <SubmitRow label="Submit CAC request" pending={f.pending} disabled={f.uploading || !owner} note="By submitting, you agree that the BiManage team may contact you about this CAC request." />
            </form>
            <NextSteps
              steps={[
                ["Initial review", "The BiManage team checks the registration route and details."],
                ["Document checklist", "The team confirms which supporting documents are needed."],
                ["Fee and approval", "You review and approve the scope and fee before work starts."],
              ]}
              callout={{ title: "Documents come next", body: "For your security, the team will confirm how to provide valid ID and supporting documents after the initial review." }}
            />
          </div>
        </>
      )}
    </div>
  );
}

const EXTENSIONS = [".com", ".com.ng", ".ng", ".org", ".net"];

export function DomainRequestPage() {
  const owner = useIsOwner();
  const [params] = useSearchParams();
  const { user } = useAuth();
  const initial = DOMAIN_KINDS.find(([v]) => v === params.get("kind"))?.[0];
  const [kind, setKind] = useState<DomainKind[]>(initial ? [initial] : []);
  const [name, setName] = useState("");
  const [ext, setExt] = useState("");
  const [registrar, setRegistrar] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [text, setText] = useState("");
  const f = useRequestForm(["domain.name", "domain.owner", "domain.registrar", "domain"]);
  const owned = kind[0] === "connect" || kind[0] === "transfer";
  const fullName = () => {
    const n = name.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "");
    return n && !n.includes(".") && ext ? `${n}${ext}` : n;
  };
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const domain = fullName();
    const kindLabel = DOMAIN_KINDS.find(([v]) => v === kind[0])?.[1];
    const local: Errors = { description: descriptionError(text) };
    if (!domain) local["domain.name"] = "Enter the domain name.";
    else if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain)) local["domain.name"] = ext || name.includes(".") ? "Enter a domain like mybusiness.com.ng (no https:// or www needed)." : "Choose an extension or type the full domain, like mybusiness.com.ng.";
    if (ownerEmail.trim() && !/^\S+@\S+\.\S+$/.test(ownerEmail.trim())) local["domain.owner"] = "Enter a valid owner email address.";
    void f.submit(
      {
        serviceType: "domain",
        description: withLines([kindLabel && `Assistance: ${kindLabel}`], text),
        domain: {
          name: domain,
          alreadyOwned: owned,
          ...(ownerName.trim() || ownerEmail.trim() ? { owner: { name: ownerName.trim(), email: ownerEmail.trim() } } : {}),
          ...(owned && registrar.trim() ? { registrar: registrar.trim() } : {}),
        },
      },
      local
    );
  };
  return (
    <div className="flex flex-col gap-6">
      {f.guard.dialog}
      <Header crumbs={[["Custom Domain Assistance", `${HUB}/domain`]]} title="Custom domain assistance request" lead="Tell us which domain you want and what you need help with." action={<ButtonLink to={`${HUB}/domain`}>Back to domain assistance</ButtonLink>} />
      <FormIntro eyebrow="BiManage team / Manual domain service" title="Let's get your domain sorted." body="Share your preferred domain and the BiManage team will guide you through the manual process." asideTitle="No payment at submission" asideBody="We'll check availability and confirm the domain price and service fee before you approve the next step." />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]">
        <form noValidate onSubmit={onSubmit} className="flex min-w-0 flex-col gap-5 rounded-2xl border border-line-card bg-surface-card p-5 shadow-card lg:p-6">
          <div>
            <h2 className="text-title-sm text-ink-strong">Domain request details</h2>
            <p className="mt-1 text-caption text-ink-muted">Enter your preferred domain and the type of assistance you need. The team will confirm availability before payment.</p>
          </div>
          {!owner && <OwnerOnlyNote />}
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <Field label="Domain name (new or existing)" required error={f.errors["domain.name"]}>
              <TextInput autoCapitalize="none" spellCheck={false} maxLength={253} placeholder="e.g. yourbusiness.com" value={name} onChange={(e) => (setName(e.target.value), f.touch())} />
            </Field>
            <Field label="Preferred domain extension">
              <SelectInput value={ext} onChange={(e) => (setExt(e.target.value), f.touch())}>
                <option value="">Choose an extension</option>
                {EXTENSIONS.map((x) => (
                  <option key={x} value={x}>
                    {x}
                  </option>
                ))}
              </SelectInput>
            </Field>
          </div>
          <Chips label="What domain assistance do you need?" options={DOMAIN_KINDS} value={kind} onChange={(v) => (setKind(v), f.touch())} />
          {owned && (
            <Field label="Where is the domain registered now? (optional)" error={f.errors["domain.registrar"]}>
              <TextInput maxLength={100} placeholder="The company you bought it from" value={registrar} onChange={(e) => (setRegistrar(e.target.value), f.touch())} />
            </Field>
          )}
          <fieldset className="flex flex-col gap-3 rounded-xl bg-surface-pale p-4">
            <legend className="sr-only">Domain owner</legend>
            <p className="text-body-sm font-semibold text-ink-strong">Who should own the domain?</p>
            <p className="text-caption text-ink-muted">The domain is registered in your name or your business's name. You always keep ownership. Leave blank to use your business name and contact email.</p>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
              <Field label="Owner name (optional)" error={f.errors["domain.owner"]}>
                <TextInput maxLength={150} placeholder="Your business name" value={ownerName} onChange={(e) => (setOwnerName(e.target.value), f.touch())} />
              </Field>
              <Field label="Owner email (optional)">
                <TextInput type="email" maxLength={254} placeholder={user?.email || "Your email"} value={ownerEmail} onChange={(e) => (setOwnerEmail(e.target.value), f.touch())} />
              </Field>
            </div>
          </fieldset>
          <Field label="Tell us how you plan to use this domain" required error={f.errors.description}>
            <TextArea rows={5} maxLength={5000} placeholder="Share your business or store name, website platform and any domain details the team should know…" value={text} onChange={(e) => (setText(e.target.value), f.touch())} />
          </Field>
          {f.contact}
          <ErrorNote error={f.formError} fallback="We couldn't send your request. Please try again." />
          <SubmitRow label="Submit domain request" pending={f.pending} disabled={f.uploading || !owner} note="By submitting, you agree that the BiManage team may contact you about this domain request." />
        </form>
        <NextSteps
          steps={[
            ["Availability check", "The team checks your preferred domain and extension."],
            ["Setup requirements", "The team confirms what is needed to register or connect the domain."],
            ["Quote and approval", "You review the domain price and service fee before work begins."],
          ]}
          callout={{ title: "Payment comes after confirmation", body: `The team will confirm availability, ownership requirements and the payment steps before proceeding. ${RENEWAL_NOTE}` }}
        />
      </div>
    </div>
  );
}

// ── Submitted confirmation ───────────────────────────────────────────────

const SUBMITTED_STEPS: Record<ServiceType, Array<[string, string]>> = {
  business_setup: [
    ["Request submitted", "Your request is safely recorded in BiManage."],
    ["The BiManage team review", "The team reviews your information and may contact you for clarification."],
    ["Confirm the service", "You review the recommended scope and any fee before work begins."],
  ],
  cac: [
    ["Request submitted", "Your request was received and recorded in BiManage."],
    ["Initial review", "The team checks your registration details."],
    ["Next: documents", "You'll receive a secure document checklist if more information is needed."],
  ],
  domain: [
    ["Request received", "Your domain request was received and recorded in BiManage."],
    ["Availability check", "The team checks the preferred domain and extension."],
    ["Next: quote and approval", "You'll receive the domain price and setup requirements for approval."],
  ],
};

function StatusCard({ r, title, body, actions, note }: { r: ServiceRequestView; title: string; body: ReactNode; actions?: ReactNode; note?: ReactNode }) {
  const Icon = r.serviceType === "domain" ? IconWorld : r.serviceType === "cac" ? IconFileText : IconRocket;
  return (
    <section aria-label="Request status" className="mx-auto flex w-full min-w-0 max-w-[47.5rem] flex-col gap-4 rounded-2xl border border-line-card bg-surface-card p-5 shadow-card lg:p-7">
      <span aria-hidden="true" className="flex size-16 items-center justify-center rounded-full bg-success-bg text-accent-teal">
        <Icon className="size-7" />
      </span>
      <Eyebrow>BiManage team · {SERVICE_NAMES[r.serviceType]}</Eyebrow>
      <h2 className="text-title-md text-ink-strong lg:text-title-lg">{title}</h2>
      <p className="text-body-sm text-ink-muted">{body}</p>
      <dl className="grid grid-cols-[minmax(0,1fr)] gap-1 rounded-xl bg-surface-tint-blue px-4 py-3 md:grid-cols-2">
        <dt className="text-caption font-semibold uppercase text-ink-secondary">Current status</dt>
        <dd className="text-body-sm font-semibold text-ink-brand">{r.statusLabel}</dd>
      </dl>
      <div className="rounded-xl bg-surface-pale px-4 py-3">
        <h3 className="text-body-lg font-semibold text-ink-strong">Request summary</h3>
        <dl className="mt-2 grid grid-cols-[minmax(0,1fr)] gap-x-4 gap-y-2 text-body-sm md:grid-cols-2">
          {(
            [
              ["Reference", r.requestNumber],
              ["Service", SERVICE_NAMES[r.serviceType]],
              r.domain ? ["Domain", r.domain.name] : null,
              ["Submitted", shortDate(r.createdAt)],
              ["Next step", NEXT_STEP[r.status]],
            ].filter(Boolean) as Array<[string, string]>
          ).map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-ink-muted">{k}</dt>
              <dd className="break-words text-ink-strong">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
      {actions && <div className="flex flex-col gap-3 md:flex-row md:flex-wrap">{actions}</div>}
      {note && <p className="text-caption text-ink-muted">{note}</p>}
    </section>
  );
}

export function RequestSubmittedPage() {
  return useCanSeeRequests() ? <RequestSubmitted /> : <RequestsHidden />;
}
function RequestSubmitted() {
  const { id = "" } = useParams();
  const req = useServiceRequest(id);
  const catalog = useServiceCatalog();
  if (req.isPending) return <ListSkeleton rows={3} />;
  if (req.error || !req.data) return <ErrorNote error={req.error} fallback="We couldn't load your request. Please try again." onRetry={() => void req.refetch()} />;
  const r = req.data;
  const hours = catalog.data?.firstResponseHours ?? 48;
  return (
    <div className="flex flex-col gap-8">
      <Header crumbs={CRUMB[r.serviceType] ? [[CRUMB[r.serviceType]!, OVERVIEW[r.serviceType].to]] : undefined} title="Request submitted" lead={`Your ${SERVICE_NAMES[r.serviceType].toLowerCase()} request has been sent.`} action={<ButtonLink to={OVERVIEW[r.serviceType].to}>{OVERVIEW[r.serviceType].label}</ButtonLink>} />
      <StatusCard
        r={r}
        title="Your request is in good hands."
        body={`The BiManage team has received your request. We'll review the details and respond within ${hours} hours.`}
        actions={
          <>
            <ButtonLink to={HUB}>Back to Business Launch Hub</ButtonLink>
            <ButtonLink to={`/services/requests/${r._id}`} variant="outlined">
              Track this request
            </ButtonLink>
          </>
        }
        note={`Please mention ${r.requestNumber} if you contact the BiManage team about this request.`}
      />
      <Steps title="What happens next?" steps={SUBMITTED_STEPS[r.serviceType]} tags={["Received", "Next", "Your approval"]} />
    </div>
  );
}

// ── My requests ──────────────────────────────────────────────────────────

const FILTERS: Array<[string, string]> = [
  ["open", "Open"],
  ["closed", "Closed"],
  ["", "All"],
];

export function MyRequestsPage() {
  return useCanSeeRequests() ? <MyRequests /> : <RequestsHidden />;
}
function MyRequests() {
  const [params, setParams] = useSearchParams();
  const filter = params.has("status") ? params.get("status") ?? "" : "open";
  const list = useMyServiceRequests(filter);
  const rows: ServiceRequestRow[] = list.data?.requests ?? [];
  return (
    <div className="flex flex-col gap-6">
      <Header crumbs={[["My requests"]]} title="My service requests" lead="Every request you've sent to the BiManage team, with its latest status." action={<ButtonLink to={HUB}>Back to hub</ButtonLink>} />
      <div role="tablist" aria-label="Show" className="flex flex-wrap gap-1">
        {FILTERS.map(([v, l]) => (
          <button key={l} role="tab" type="button" aria-selected={filter === v} onClick={() => setParams({ status: v }, { replace: true })} className={cn("h-10 rounded-lg px-4 text-body-lg font-semibold", filter === v ? "bg-surface-tonal text-ink-brand" : "text-ink-secondary hover:bg-surface-pale")}>
            {l}
          </button>
        ))}
      </div>
      {list.isPending ? (
        <ListSkeleton rows={3} />
      ) : list.error ? (
        <ErrorNote error={list.error} fallback="We couldn't load your requests. Please try again." onRetry={() => void list.refetch()} />
      ) : rows.length === 0 ? (
        <section className="flex flex-col items-start gap-3 rounded-2xl border border-line-card bg-surface-card p-5 shadow-card">
          <h2 className="text-title-sm text-ink-strong">{filter === "open" ? "No open requests" : filter === "closed" ? "No closed requests" : "No requests yet"}</h2>
          <p className="text-body-sm text-ink-muted">Requests you send from Start a Business appear here with their latest status.</p>
          <ButtonLink to={HUB} variant="tonal">
            Explore business services
          </ButtonLink>
        </section>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((r) => (
            <li key={r._id}>
              <Link to={`/services/requests/${r._id}`} className="flex flex-col gap-2 rounded-2xl border border-line-card bg-surface-card p-4 shadow-card hover:bg-surface-pale md:flex-row md:items-center md:justify-between">
                <span className="min-w-0">
                  <span className="block text-body-lg font-semibold text-ink-strong">{SERVICE_NAMES[r.serviceType]}</span>
                  <span className="block break-words text-body-sm text-ink-muted">
                    {r.requestNumber}
                    {r.domainName ? ` · ${r.domainName}` : ""} · Sent {shortDate(r.createdAt)}
                  </span>
                </span>
                <span className="flex flex-wrap items-center gap-3">
                  {r.quoteTotal != null && r.status === "quote_sent" && <span className="text-body-sm font-semibold text-ink-strong">Quote {nairaExact(r.quoteTotal)}</span>}
                  <StatusPill status={r.status} label={r.statusLabel} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ── Tracking ─────────────────────────────────────────────────────────────

const TRACK_TITLE: Record<ServiceType, string> = { business_setup: "Business setup request status", cac: "CAC request status", domain: "Domain request status" };
const HEADLINE: Record<ServiceStatus, string> = {
  submitted: "Your request is in good hands.",
  awaiting_team: "Your request is being reviewed.",
  awaiting_customer: "The BiManage team needs a little more information.",
  quote_sent: "Your quote is ready.",
  processing: "Work on your request has started.",
  completed: "Your request is complete.",
  unable_to_proceed: "We couldn't proceed with this request.",
};
const BODY: Record<ServiceStatus, string> = {
  submitted: "Your request is recorded. The BiManage team will review the details and contact you.",
  awaiting_team: "Your request is recorded. The BiManage team is checking the details and will update you if anything else is needed.",
  awaiting_customer: "Reply below with the details or documents the BiManage team asked for, so the team can continue.",
  quote_sent: "Review the quote below. Work starts once the payment is confirmed, and you can decline if it isn't right for you.",
  processing: "The BiManage team is working on your request and will update you here.",
  completed: "The BiManage team has finished this request. You can still see every update below.",
  unable_to_proceed: "The BiManage team couldn't continue with this request. The reason is below.",
};

const EVENT_LABEL: Record<string, string> = {
  submitted: "Request submitted",
  status: "Status updated",
  message: "Message",
  info_requested: "Information requested",
  quote_sent: "Quote sent",
  quote_declined: "Quote declined",
  payment: "Payment received",
  domain_updated: "Domain details updated",
};

function Files({ files }: { files: Attachment[] }) {
  if (!files.length) return null;
  return (
    <ul className="mt-2 flex min-w-0 flex-wrap gap-2">
      {files.map((a, i) => (
        <li key={`${a.url}-${i}`} className="min-w-0 max-w-full">
          <a href={a.url} target="_blank" rel="noreferrer noopener" className="inline-flex max-w-full items-center gap-1 rounded-full bg-surface-tint-blue px-3 py-1 text-body-sm text-ink-brand underline-offset-2 hover:underline">
            <IconPaperclip aria-hidden="true" className="size-4 shrink-0" />
            <span className="truncate">{a.name || `File ${i + 1}`}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

function Card({ title, children, tone = "card", label }: { title: string; children: ReactNode; tone?: "card" | "warm" | "blue"; label?: string }) {
  return (
    <section aria-label={label ?? title} className={cn("min-w-0 rounded-2xl p-5 shadow-card lg:p-6", tone === "card" ? "border border-line-card bg-surface-card" : tone === "warm" ? "bg-surface-tint-warm" : "bg-surface-tint-blue")}>
      <h2 className="text-title-sm text-ink-strong">{title}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function Rows({ rows }: { rows: Array<[string, ReactNode] | null | false> }) {
  return (
    <dl className="grid grid-cols-[minmax(0,1fr)] gap-x-6 gap-y-3 md:grid-cols-[fit-content(12rem)_minmax(0,1fr)]">
      {(rows.filter(Boolean) as Array<[string, ReactNode]>).map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-body-sm text-ink-muted">{k}</dt>
          <dd className="break-words text-body-sm text-ink-strong [overflow-wrap:anywhere]">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function RequestDetails({ r }: { r: ServiceRequestView }) {
  if (r.cac) {
    return (
      <Card title="Registration details">
        <Rows rows={[["Registration type", entityLabel(r.cac.entityType)], ["Proposed names", r.cac.proposedNames.join(", ") || "None given"], r.cac.natureOfBusiness ? ["Nature of business", r.cac.natureOfBusiness] : null]} />
        <p className="mt-4 rounded-xl bg-surface-pale px-4 py-3 text-caption text-ink-secondary">{r.cac.note || AGENT_NOTE}</p>
      </Card>
    );
  }
  if (r.domain) {
    const d = r.domain;
    const dnsEmpty = !d.dns.nameservers.length && !d.dns.records.length && !d.dns.notes;
    return (
      <Card title="Your domain">
        <div className="flex flex-col gap-4">
          <Rows rows={[["Domain", d.name], ["Request", d.alreadyOwned ? "A domain you already own" : "A new domain"]]} />
          <div className="rounded-xl bg-surface-pale p-4">
            <h3 className="text-body-sm font-semibold text-ink-strong">Owner</h3>
            <p className="mt-1 break-words text-body-sm text-ink-strong">
              {d.owner.name || "Your business"}
              {d.owner.email ? ` · ${d.owner.email}` : ""}
            </p>
            <p className="mt-1 text-caption text-ink-muted">{d.ownershipNote}</p>
          </div>
          <div className="rounded-xl bg-surface-pale p-4">
            <h3 className="text-body-sm font-semibold text-ink-strong">Registrar</h3>
            <p className="mt-1 break-words text-body-sm text-ink-strong">{d.registrar || "The BiManage team will confirm the registrar."}</p>
            {(d.registeredAt || d.renewalDate) && (
              <div className="mt-2">
                <Rows rows={[d.registeredAt ? ["Registered", shortDate(d.registeredAt)] : null, d.renewalDate ? ["Renews", shortDate(d.renewalDate)] : null]} />
              </div>
            )}
            <p className="mt-2 text-caption text-ink-muted">{RENEWAL_NOTE}</p>
          </div>
          <div className="rounded-xl bg-surface-pale p-4">
            <h3 className="text-body-sm font-semibold text-ink-strong">DNS</h3>
            {dnsEmpty ? (
              <p className="mt-1 text-body-sm text-ink-muted">The BiManage team adds the DNS settings here once the domain is set up.</p>
            ) : (
              <div className="mt-1 flex flex-col gap-2 text-body-sm text-ink-strong">
                {d.dns.nameservers.length > 0 && <p className="break-words">Nameservers: {d.dns.nameservers.join(", ")}</p>}
                {d.dns.records.length > 0 && (
                  <ul className="flex flex-col gap-1">
                    {d.dns.records.map((rec, i) => (
                      <li key={i} className="break-words font-mono text-caption [overflow-wrap:anywhere]">
                        {rec.type} {rec.host} {rec.value}
                        {rec.ttl ? ` (TTL ${rec.ttl})` : ""}
                      </li>
                    ))}
                  </ul>
                )}
                {d.dns.notes && <p className="text-caption text-ink-muted">{d.dns.notes}</p>}
              </div>
            )}
          </div>
        </div>
      </Card>
    );
  }
  return (
    <Card title="Your request">
      <Rows rows={[["Help with", r.setup?.needs.length ? r.setup.needs.join(", ") : "Not specified"]]} />
    </Card>
  );
}

function QuoteCard({ r, paymentsAvailable, owner }: { r: ServiceRequestView; paymentsAvailable: boolean; owner: boolean }) {
  const q = r.quote!;
  const pay = usePayQuote(r._id);
  const decline = useDeclineQuote(r._id);
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState("");
  const [goError, setGoError] = useState<unknown>(null);
  const startPay = () => {
    setGoError(null);
    pay.mutate(undefined, {
      onSuccess: (res) => {
        try {
          paystackRedirect.go(res.authorizationUrl);
        } catch (err) {
          setGoError(err);
        }
      },
    });
  };
  const state = q.status === "paid" ? `Paid ${shortDate(q.paidAt)}` : q.status === "declined" ? `Declined ${shortDate(q.declinedAt)}` : q.status === "sent" ? "Awaiting payment" : "No longer valid";
  return (
    <Card title="Your quote" label="Quote">
      <div className="flex flex-col gap-4">
        <p className="flex flex-wrap items-center gap-2 text-body-sm text-ink-muted">
          Sent {shortDate(q.sentAt)} <Status tone={q.status === "paid" ? "success" : q.status === "sent" ? "warning" : "neutral"}>{state}</Status>
        </p>
        <table className="w-full text-left text-body-sm">
          <caption className="sr-only">Quote items</caption>
          <thead>
            <tr className="text-caption uppercase text-ink-secondary">
              <th scope="col" className="pb-2 font-semibold">
                Item
              </th>
              <th scope="col" className="pb-2 text-right font-semibold">
                Amount
              </th>
            </tr>
          </thead>
          <tbody>
            {q.items.map((i, n) => (
              <tr key={n} className="border-t border-line-card">
                <td className="break-words py-2 pr-3 text-ink-strong [overflow-wrap:anywhere]">{i.description}</td>
                <td className="whitespace-nowrap py-2 text-right text-ink-strong">{nairaExact(i.amount)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-line-strong">
              <th scope="row" className="pt-2 font-semibold text-ink-strong">
                Total
              </th>
              <td className="whitespace-nowrap pt-2 text-right text-body-lg font-semibold text-ink-brand">{nairaExact(q.total)}</td>
            </tr>
          </tfoot>
        </table>
        {q.note && <p className="whitespace-pre-wrap rounded-xl bg-surface-pale px-4 py-3 text-body-sm text-ink-strong">{q.note}</p>}
        {r.actions.pay && (
          <>
            {!paymentsAvailable && <p className="rounded-xl bg-surface-tint-warm px-4 py-3 text-body-sm text-ink-strong">Online payments are paused right now. Please try again later, or reply below and the BiManage team will help.</p>}
            {!owner && <p className="text-body-sm text-ink-muted">Only the business owner can pay or decline this quote.</p>}
            <p className="text-caption text-ink-muted">You'll pay securely with Paystack. Work starts once the payment is confirmed.</p>
            <ErrorNote error={pay.error ?? goError} fallback="We couldn't start the payment. Please try again." />
            <div className="flex flex-col gap-3 md:flex-row">
              <Button onClick={startPay} loading={pay.isPending} loadingText="Opening Paystack…" disabled={!paymentsAvailable || !owner}>
                Pay {nairaExact(q.total)}
              </Button>
              <Button variant="outlined" onClick={() => setDeclining(true)} disabled={!owner || pay.isPending}>
                Decline quote
              </Button>
            </div>
          </>
        )}
        {q.status === "declined" && q.declinedReason && <p className="text-body-sm text-ink-muted">Your reason: {q.declinedReason}</p>}
      </div>
      <Dialog
        open={declining}
        onClose={() => setDeclining(false)}
        title="Decline this quote?"
        description="The BiManage team will be told and can send a new quote or talk through other options with you."
        actions={
          <>
            <Button variant="secondary" onClick={() => setDeclining(false)} disabled={decline.isPending}>
              Keep quote
            </Button>
            <Button variant="destructive" loading={decline.isPending} loadingText="Declining…" onClick={() => decline.mutate(reason.trim() ? { reason: reason.trim() } : {}, { onSuccess: () => setDeclining(false) })}>
              Decline quote
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <Field label="Reason (optional)">
            <TextArea rows={3} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Tell the BiManage team why, so they can help" />
          </Field>
          <ErrorNote error={decline.error} fallback="We couldn't decline the quote. Please try again." />
        </div>
      </Dialog>
    </Card>
  );
}

function ReplyBox({ r }: { r: ServiceRequestView }) {
  const reply = useReplyServiceRequest(r._id);
  const [message, setMessage] = useState("");
  const [files, setFiles] = useState<Attachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const send = (e: FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return setError("Write a message.");
    setError(undefined);
    reply.mutate(
      { message: message.trim(), ...(files.length ? { attachments: files } : {}) },
      {
        onSuccess: () => {
          setMessage("");
          setFiles([]);
          setSent(true);
        },
        onError: (err) => setError(fieldErrors(err, ["message"]).message),
      }
    );
  };
  return (
    <form noValidate onSubmit={send} aria-label="Reply to the BiManage team" className="flex min-w-0 flex-col gap-4 rounded-2xl border border-line-card bg-surface-card p-5 shadow-card lg:p-6">
      <h2 className="text-title-sm text-ink-strong">{r.status === "awaiting_customer" ? "Send the information" : "Message the BiManage team"}</h2>
      {sent && (
        <p role="status" className="flex items-center gap-2 rounded-xl bg-success-bg px-4 py-3 text-body-sm text-success">
          <IconCircleCheck aria-hidden="true" className="size-5 shrink-0" /> Message sent. The BiManage team will reply here.
        </p>
      )}
      <Field label="Your message" error={error}>
        <TextArea rows={4} maxLength={5000} value={message} onChange={(e) => (setMessage(e.target.value), setSent(false))} placeholder="Write your reply…" />
      </Field>
      <AttachmentPicker value={files} onChange={setFiles} onBusy={setUploading} />
      {!error && <ErrorNote error={reply.error && !fieldErrors(reply.error, ["message"]).message ? reply.error : null} fallback="We couldn't send your message. Please try again." />}
      <Button type="submit" className="md:self-start md:px-8" loading={reply.isPending} loadingText="Sending…" disabled={uploading}>
        Send message
      </Button>
    </form>
  );
}

/** Back from Paystack (?reference=…): confirm the payment once, then tidy the address. */
function usePaymentReturn(id: string) {
  const [params, setParams] = useSearchParams();
  const reference = params.get("reference") || params.get("trxref");
  const verify = useVerifyQuotePayment(id);
  const done = useRef<string | null>(null);
  const [result, setResult] = useState<{ status: string; message?: string } | null>(null);
  useEffect(() => {
    if (!reference || done.current === reference) return;
    done.current = reference;
    verify.mutate(reference, {
      onSuccess: (res) => {
        setResult({ status: res.status, message: res.message });
        const next = new URLSearchParams(params);
        next.delete("reference");
        next.delete("trxref");
        setParams(next, { replace: true });
      },
      onError: () => setResult({ status: "error" }),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reference]);
  return { checking: verify.isPending, result, retry: () => reference && verify.mutate(reference, { onSuccess: (res) => setResult({ status: res.status, message: res.message }) }) };
}

function PaymentBanner({ checking, result }: { checking: boolean; result: { status: string; message?: string } | null }) {
  if (checking) return <p role="status" className="rounded-xl bg-surface-tint-blue px-4 py-3 text-body-sm text-ink-strong">Confirming your payment…</p>;
  if (!result) return null;
  if (result.status === "success")
    return (
      <p role="status" className="flex items-center gap-2 rounded-xl bg-success-bg px-4 py-3 text-body-sm font-semibold text-success">
        <IconCircleCheck aria-hidden="true" className="size-5 shrink-0" /> Payment received. Work on your request has started.
      </p>
    );
  if (result.status === "pending") return <p role="status" className="rounded-xl bg-surface-tint-warm px-4 py-3 text-body-sm text-ink-strong">We couldn't confirm the payment yet. We'll update this page as soon as Paystack confirms it.</p>;
  return (
    <p role="alert" className="rounded-xl bg-danger-bg px-4 py-3 text-body-sm text-danger">
      {result.status === "error" ? "We couldn't check your payment. Refresh the page in a moment." : "The payment didn't go through. You haven't been charged for this attempt. You can try again below."}
    </p>
  );
}

export function RequestTrackingPage() {
  return useCanSeeRequests() ? <RequestTracking /> : <RequestsHidden />;
}
function RequestTracking() {
  const { id = "" } = useParams();
  const owner = useIsOwner();
  const req = useServiceRequest(id);
  const catalog = useServiceCatalog();
  const payment = usePaymentReturn(id);
  if (req.isPending) return <ListSkeleton rows={4} />;
  if (req.error || !req.data) return <ErrorNote error={req.error} fallback="We couldn't load this request. Please try again." onRetry={() => void req.refetch()} />;
  const r = req.data;
  const back = OVERVIEW[r.serviceType];
  const events = [...r.timeline].reverse();
  return (
    <div className="flex flex-col gap-6">
      <Header crumbs={CRUMB[r.serviceType] ? [[CRUMB[r.serviceType]!, back.to]] : undefined} title={TRACK_TITLE[r.serviceType]} lead={`Follow the progress of your ${SERVICE_NAMES[r.serviceType].toLowerCase()} request.`} action={<ButtonLink to={back.to}>{back.label}</ButtonLink>} />
      <PaymentBanner checking={payment.checking} result={payment.result} />
      <StatusCard
        r={r}
        title={HEADLINE[r.status]}
        body={BODY[r.status]}
        actions={
          <>
            <ButtonLink to={HUB}>Back to Start a Business</ButtonLink>
            <ButtonLink to="/services/requests" variant="outlined">
              View my requests
            </ButtonLink>
          </>
        }
      />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-5">
          {r.infoRequest && (
            <Card title="Information requested" tone="warm">
              <p className="whitespace-pre-wrap text-body-sm text-ink-strong">{r.infoRequest.message}</p>
              {r.infoRequest.documents.length > 0 && (
                <ul className="mt-3 list-disc pl-5 text-body-sm text-ink-strong">
                  {r.infoRequest.documents.map((d) => (
                    <li key={d}>{d}</li>
                  ))}
                </ul>
              )}
              <p className="mt-3 text-caption text-ink-muted">Reply below and attach the files. Requested {shortDate(r.infoRequest.requestedAt)}.</p>
            </Card>
          )}
          {r.quote && <QuoteCard r={r} paymentsAvailable={catalog.data?.paymentsAvailable ?? true} owner={owner} />}
          {r.refundInProgress && (
            <Card title="Refund in progress" tone="blue">
              <p className="text-body-sm text-ink-strong">The BiManage team is refunding your payment for this request. You'll get a notification when it has been sent.</p>
            </Card>
          )}
          {r.status === "unable_to_proceed" && r.unableReason && (
            <Card title="Why we couldn't proceed">
              <p className="whitespace-pre-wrap text-body-sm text-ink-strong">{r.unableReason}</p>
            </Card>
          )}
          {r.actions.reply && <ReplyBox r={r} />}
          <section aria-labelledby="timeline-title" className="flex min-w-0 flex-col gap-3">
            <h2 id="timeline-title" className="text-title-sm text-ink-strong lg:text-section-title">
              Your request timeline
            </h2>
            <ol className="flex flex-col gap-3">
              {events.map((e) => (
                <li key={e._id} className={cn("min-w-0 rounded-xl border border-line-card p-4", e.by === "you" ? "bg-surface-card" : "bg-surface-pale")}>
                  <p className="flex flex-wrap items-center gap-2 text-caption text-ink-secondary">
                    <span className="font-semibold uppercase text-accent-teal">{e.type === "status" && e.statusLabel ? e.statusLabel : EVENT_LABEL[e.type] ?? "Update"}</span>
                    <span>
                      {e.by === "you" ? "You" : e.by} · {shortDate(e.at)}
                    </span>
                  </p>
                  {e.message && <p className="mt-1 whitespace-pre-wrap break-words text-body-sm text-ink-strong">{e.message}</p>}
                  {e.amount != null && <p className="mt-1 text-body-sm font-semibold text-ink-strong">{nairaExact(e.amount)}</p>}
                  {e.documents.length > 0 && <p className="mt-1 text-body-sm text-ink-muted">Documents: {e.documents.join(", ")}</p>}
                  <Files files={e.attachments} />
                </li>
              ))}
            </ol>
          </section>
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          <RequestDetails r={r} />
          <Card title="What you sent">
            <p className="whitespace-pre-wrap break-words text-body-sm text-ink-strong">{r.description}</p>
            <Files files={r.attachments} />
            <div className="mt-4">
              <Rows rows={[["Business", r.businessName || "Your business"], ["Contact", `${r.contactEmail}${r.contactPhone ? ` · ${r.contactPhone}` : ""}`]]} />
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
