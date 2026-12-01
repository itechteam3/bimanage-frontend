import { useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { IconBuildingFactory2, IconCircleCheck, IconFileDescription, IconSearch, IconWorld } from "@tabler/icons-react";
import { Button } from "@/components/ui/Button";
import { Field, TextArea, TextInput } from "@/components/ui/Field";
import { PageTitle } from "@/components/page/Blocks";
import { ErrorNote } from "@/components/feedback/ErrorNote";
import { api, ApiError } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/AuthProvider";
import { cn } from "@/lib/cn";
import { Container, PublicLayout } from "@/pages/landing/PublicLayout";

// International sourcing, coming soon (Figma "International Manufacturer
// Hub"). Importers (usually wholesalers) and manufacturers register interest;
// the BiManage team contacts them when it opens. Public at
// /international-sourcing (manufacturers usually have no account) and in the
// app at /source/international. POST /public/sourcing-interest.

type Role = "importer" | "manufacturer";
const CATEGORIES: Array<[string, string]> = [
  ["fashion", "Fashion and textiles"],
  ["beauty", "Beauty and personal care"],
  ["food", "Food and drinks"],
  ["electronics", "Electronics"],
  ["home", "Home and kitchen"],
  ["health", "Health"],
  ["agriculture", "Agriculture"],
  ["packaging", "Packaging"],
  ["building", "Building materials"],
  ["industrial", "Industrial supplies"],
  ["baby", "Baby and kids"],
  ["other", "Other"],
];

const EXPECT: Array<{ icon: typeof IconSearch; title: string; body: string }> = [
  { icon: IconSearch, title: "Manufacturer discovery", body: "Explore manufacturer profiles and product ranges in one place." },
  { icon: IconBuildingFactory2, title: "Supplier information", body: "Review business details, capabilities and product information before you order." },
  { icon: IconFileDescription, title: "Sourcing requests", body: "Prepare product, quantity and delivery requirements for follow-up." },
];

type Form = { role: Role; name: string; business: string; country: string; categories: string[]; email: string; phone: string; note: string; consent: boolean; website: string };
type Errors = Partial<Record<keyof Form, string>>;

function validate(f: Form): Errors {
  const e: Errors = {};
  if (!f.name.trim()) e.name = "Enter your name.";
  if (!f.business.trim()) e.business = "Enter your business name.";
  if (f.country.trim().length < 2) e.country = "Enter your country.";
  if (!f.categories.length) e.categories = "Choose at least one product category.";
  if (!f.email.trim()) e.email = "Enter your email address.";
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) e.email = "Enter a valid email address.";
  if (f.phone && !/^[+0-9 ()-]*$/.test(f.phone)) e.phone = "Use digits, spaces, + and - only.";
  if (!f.consent) e.consent = "Tick the box so the BiManage team can contact you.";
  return e;
}

function InterestForm() {
  const { user } = useAuth();
  const [form, setForm] = useState<Form>({ role: "importer", name: user?.name ?? "", business: "", country: "", categories: [], email: user?.email ?? "", phone: "", note: "", consent: false, website: "" });
  const [errors, setErrors] = useState<Errors>({});
  const send = useMutation({ mutationFn: (body: Omit<Form, never>) => api<{ message: string }>("/public/sourcing-interest", { method: "POST", body }) });
  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    if (errors[k]) setErrors((x) => ({ ...x, [k]: undefined }));
  };
  // Server field errors land on the right field.
  const server: Errors = {};
  if (send.error instanceof ApiError && send.error.status === 400 && Array.isArray(send.error.data.errors)) {
    for (const e of send.error.data.errors as Array<{ field: string; message: string }>) server[e.field as keyof Form] ??= e.message;
  }
  const err = (k: keyof Form) => errors[k] ?? server[k];

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = validate(form);
    setErrors(found);
    if (Object.keys(found).length) return;
    send.mutate({ ...form, name: form.name.trim(), business: form.business.trim(), country: form.country.trim(), email: form.email.trim(), phone: form.phone.trim(), note: form.note.trim() });
  };

  if (send.isSuccess)
    return (
      <div role="status" className="flex flex-col items-start gap-3 rounded-2xl bg-success-bg p-6 text-success-ink">
        <IconCircleCheck aria-hidden="true" className="size-8" />
        <p className="text-title-sm">You're on the list</p>
        <p className="text-body-sm">{send.data?.message ?? "The BiManage team will contact you when international sourcing opens."}</p>
      </div>
    );

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-5" aria-label="Register your interest">
      <fieldset className="flex min-w-0 flex-col gap-2">
        <legend className="mb-1 text-body-sm font-semibold text-ink-strong">I want to</legend>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2" role="radiogroup" aria-label="I want to">
          {([
            ["importer", "Import products", "For wholesalers and businesses buying from manufacturers abroad."],
            ["manufacturer", "Supply products", "For manufacturers who want to sell to BiManage businesses."],
          ] as Array<[Role, string, string]>).map(([r, title, body]) => (
            <label key={r} className={cn("flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border p-4", form.role === r ? "border-ink-brand bg-surface-tint-blue" : "border-line-card bg-surface-card")}>
              <input type="radio" name="role" value={r} checked={form.role === r} onChange={() => set("role", r)} className="mt-1 size-4 accent-[var(--color-brand-navy)]" />
              <span className="min-w-0">
                <span className="block font-semibold text-ink-strong">{title}</span>
                <span className="block text-body-sm text-ink-muted">{body}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
        <Field label="Your name" error={err("name")}>
          <TextInput autoComplete="name" maxLength={80} value={form.name} onChange={(e) => set("name", e.target.value)} />
        </Field>
        <Field label="Business name" error={err("business")}>
          <TextInput autoComplete="organization" maxLength={120} value={form.business} onChange={(e) => set("business", e.target.value)} />
        </Field>
        <Field label="Country" error={err("country")}>
          <TextInput autoComplete="country-name" maxLength={60} value={form.country} onChange={(e) => set("country", e.target.value)} />
        </Field>
        <Field label="Email" error={err("email")}>
          <TextInput type="email" autoComplete="email" maxLength={254} value={form.email} onChange={(e) => set("email", e.target.value)} />
        </Field>
        <Field label="Phone (optional)" error={err("phone")}>
          <TextInput type="tel" autoComplete="tel" maxLength={30} value={form.phone} onChange={(e) => set("phone", e.target.value)} />
        </Field>
      </div>
      <fieldset className="flex min-w-0 flex-col gap-2" aria-describedby={err("categories") ? "cat-error" : undefined}>
        <legend className="mb-1 text-body-sm font-semibold text-ink-strong">Product categories</legend>
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map(([k, label]) => {
            const on = form.categories.includes(k);
            return (
              <button
                key={k}
                type="button"
                aria-pressed={on}
                onClick={() => set("categories", on ? form.categories.filter((c) => c !== k) : [...form.categories, k])}
                className={cn("min-h-11 rounded-full px-4 text-body-sm font-semibold", on ? "bg-surface-tint-blue text-ink-brand ring-1 ring-ink-brand" : "bg-surface-pale text-ink-muted hover:text-ink-brand")}
              >
                {label}
              </button>
            );
          })}
        </div>
        {err("categories") && (
          <p id="cat-error" role="alert" className="text-body-sm text-danger">
            {err("categories")}
          </p>
        )}
      </fieldset>
      <Field label="Anything else? (optional)" error={err("note")}>
        <TextArea rows={3} maxLength={1000} value={form.note} onChange={(e) => set("note", e.target.value)} placeholder="For example, the products, quantities or countries you have in mind." />
      </Field>
      {/* Hidden from people; bots fill it in. */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" value={form.website} onChange={(e) => set("website", e.target.value)} />
      <div className="flex flex-col gap-1">
        <label className="flex min-h-11 cursor-pointer items-start gap-3 text-body-sm text-ink-strong">
          <input type="checkbox" checked={form.consent} onChange={(e) => set("consent", e.target.checked)} className="mt-0.5 size-5 accent-[var(--color-brand-navy)]" aria-invalid={Boolean(err("consent"))} />
          <span>The BiManage team may contact me by email or phone about international sourcing. I can ask to be removed at any time.</span>
        </label>
        {err("consent") && (
          <p role="alert" className="text-body-sm text-danger">
            {err("consent")}
          </p>
        )}
      </div>
      <ErrorNote error={send.error instanceof ApiError && send.error.status === 400 ? null : send.error} fallback="We couldn't save your interest just now. Please try again." />
      <Button type="submit" loading={send.isPending} loadingText="Sending…" className="md:self-start md:px-10">
        Register interest
      </Button>
    </form>
  );
}

function SourcingContent() {
  return (
    <div className="flex flex-col gap-8">
      <section className="grid grid-cols-[minmax(0,1fr)] items-center gap-6 rounded-2xl border border-line-card bg-surface-card p-6 shadow-card lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:p-8">
        <div className="flex min-w-0 flex-col gap-3">
          <span className="w-fit rounded-full bg-surface-tint-blue px-3 py-1 text-caption font-semibold uppercase text-ink-brand">More is on the way</span>
          <h2 className="text-title-lg text-ink-strong">Source globally with confidence.</h2>
          <p className="text-body-lg text-ink-muted">A dedicated place for discovering manufacturers, comparing product ranges and preparing larger sourcing requests. It is planned for a future release; register your interest and the BiManage team will contact you when it opens.</p>
        </div>
        <div className="flex items-center justify-center" aria-hidden="true">
          <span className="flex size-28 items-center justify-center rounded-full bg-surface-tint-blue text-ink-brand">
            <IconWorld className="size-16" stroke={1.5} />
          </span>
        </div>
      </section>
      <section aria-labelledby="expect-h" className="flex flex-col gap-4">
        <h2 id="expect-h" className="text-caption font-semibold uppercase text-ink-muted">What to expect</h2>
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-3">
          {EXPECT.map(({ icon: Icon, title, body }) => (
            <li key={title} className="flex min-w-0 flex-col gap-3 rounded-2xl border border-line-card bg-surface-card p-5 shadow-card">
              <span className="w-fit rounded-full bg-surface-tint-blue px-3 py-1 text-caption font-semibold uppercase text-ink-brand">Coming soon</span>
              <Icon aria-hidden="true" className="size-7 text-ink-brand" stroke={1.5} />
              <h3 className="text-title-sm text-ink-strong">{title}</h3>
              <p className="text-body-sm text-ink-muted">{body}</p>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="register-h" className="flex flex-col gap-4 rounded-2xl border border-line-card bg-surface-card p-6 shadow-card lg:p-8">
        <div>
          <h2 id="register-h" className="text-title-md text-ink-strong">Register your interest</h2>
          <p className="mt-1 text-body-sm text-ink-muted">Wholesalers who want to import, and manufacturers who want to supply. It takes a minute.</p>
        </div>
        <InterestForm />
      </section>
      <p className="text-body-sm text-ink-muted">Manufacturer discovery and sourcing requests are planned for a future release. Availability and timing will be announced when they're confirmed.</p>
    </div>
  );
}

const ComingSoon = () => <span className="rounded-full bg-surface-tint-blue px-3 py-1 text-caption font-semibold uppercase text-ink-brand">Coming soon</span>;

/** In the app (Source area): /source/international. */
export function InternationalSourcingAppPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageTitle actions={<ComingSoon />}>International Manufacturer Hub</PageTitle>
      <p className="-mt-3 text-body-lg text-ink-muted">Explore a future way to discover and source products from manufacturers.</p>
      <SourcingContent />
    </div>
  );
}

/** Public (manufacturers usually have no account): /international-sourcing. */
export default function InternationalSourcingPublicPage() {
  return (
    <PublicLayout>
      <Container>
        <div className="flex flex-col gap-6 py-10 lg:py-16">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="text-page-title text-ink-strong">International Manufacturer Hub</h1>
              <p className="mt-2 text-body-lg text-ink-muted">Explore a future way to discover and source products from manufacturers.</p>
            </div>
            <ComingSoon />
          </div>
          <SourcingContent />
        </div>
      </Container>
    </PublicLayout>
  );
}
