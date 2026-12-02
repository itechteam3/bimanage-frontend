import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { browser } from "@/lib/store/api";
import type { Attachment } from "@/lib/attachments";
import type { StatusTone } from "@/components/ui";

// the BiManage team launch services ("Start a Business"): CAC registration, custom
// domain help and business set-up help (backend #129, /api/services). Every
// query key starts with "services" (live updates: topic "services").

export type ServiceType = "cac" | "domain" | "business_setup";
export type ServiceStatus = "submitted" | "awaiting_team" | "awaiting_customer" | "quote_sent" | "processing" | "completed" | "unable_to_proceed";
export type CacEntityType = "business_name" | "limited_company" | "incorporated_trustees";
export type DnsRecordType = "A" | "AAAA" | "CNAME" | "TXT" | "MX" | "NS";

export interface CatalogService {
  type: ServiceType;
  label: string;
  available: boolean;
  note: string;
  unavailableMessage: string | null;
}
export interface Catalog {
  services: CatalogService[];
  statuses: Array<{ value: ServiceStatus; label: string }>;
  firstResponseHours: number;
  paymentsAvailable: boolean;
}

export interface DnsRecord {
  type: DnsRecordType;
  host: string;
  value: string;
  ttl?: number | null;
}
export interface DomainDetails {
  name: string;
  alreadyOwned: boolean;
  owner: { name: string; email: string };
  registrar: string;
  dns: { nameservers: string[]; records: DnsRecord[]; notes: string };
  registeredAt: string | null;
  renewalDate: string | null;
  ownershipNote: string;
}

export interface Quote {
  version: number;
  items: Array<{ description: string; amount: number }>;
  total: number;
  currency: "NGN";
  note: string;
  status: "sent" | "declined" | "paid" | "withdrawn" | null;
  sentAt: string | null;
  declinedAt: string | null;
  declinedReason: string;
  paidAt: string | null;
}

export interface TimelineEvent {
  _id: string;
  type: string;
  by: string;
  status: ServiceStatus | null;
  statusLabel: string | null;
  message: string;
  attachments: Attachment[];
  documents: string[];
  amount: number | null;
  at: string;
}

export interface ServiceRequestRow {
  _id: string;
  requestNumber: string;
  serviceType: ServiceType;
  serviceLabel: string;
  status: ServiceStatus;
  statusLabel: string;
  domainName: string | null;
  quoteTotal: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface ServiceRequestView {
  _id: string;
  requestNumber: string;
  serviceType: ServiceType;
  serviceLabel: string;
  status: ServiceStatus;
  statusLabel: string;
  businessName: string;
  contactEmail: string;
  contactPhone: string;
  description: string;
  attachments: Attachment[];
  cac: { entityType: CacEntityType | null; proposedNames: string[]; natureOfBusiness: string; note: string } | null;
  domain: DomainDetails | null;
  setup: { needs: string[] } | null;
  infoRequest: { message: string; documents: string[]; requestedAt: string } | null;
  quote: Quote | null;
  refundInProgress: boolean;
  unableReason: string;
  actions: { reply: boolean; pay: boolean; declineQuote: boolean };
  timeline: TimelineEvent[];
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface NewServiceRequest {
  serviceType: ServiceType;
  description: string;
  contactEmail?: string;
  contactPhone?: string;
  attachments?: Attachment[];
  cac?: { entityType: CacEntityType; proposedNames: string[]; natureOfBusiness?: string };
  domain?: { name: string; alreadyOwned?: boolean; owner?: { name: string; email: string }; registrar?: string };
  setup?: { needs: string[] };
}

// ── Labels ───────────────────────────────────────────────────────────────

export const STATUS_LABELS: Record<ServiceStatus, string> = {
  submitted: "Request submitted",
  awaiting_team: "Awaiting BiManage team response",
  awaiting_customer: "Awaiting your information",
  quote_sent: "Quote sent / Awaiting payment",
  processing: "In progress",
  completed: "Completed",
  unable_to_proceed: "Unable to proceed",
};
const STATUS_TONES: Record<ServiceStatus, StatusTone> = {
  submitted: "neutral",
  awaiting_team: "neutral",
  awaiting_customer: "warning",
  quote_sent: "warning",
  processing: "live",
  completed: "success",
  unable_to_proceed: "danger",
};
export const statusTone = (s: ServiceStatus): StatusTone => STATUS_TONES[s] ?? "neutral";

/** What happens next, in the customer's words, for each status. */
export const NEXT_STEP: Record<ServiceStatus, string> = {
  submitted: "The BiManage team will review your request and contact you.",
  awaiting_team: "A BiManage team member is reviewing your request.",
  awaiting_customer: "Send the information the BiManage team asked for below.",
  quote_sent: "Review the quote. Work starts after you pay.",
  processing: "The BiManage team is working on your request.",
  completed: "Your request is complete.",
  unable_to_proceed: "The BiManage team can't continue with this request.",
};

export const SERVICE_NAMES: Record<ServiceType, string> = {
  business_setup: "Business set-up assistance",
  cac: "CAC registration assistance",
  domain: "Custom domain assistance",
};

export const ENTITY_TYPES: Array<[CacEntityType, string, string]> = [
  ["business_name", "Business name", "For a sole trader or partnership trading under a name."],
  ["limited_company", "Private company", "A private limited company (Ltd) with directors and shareholders."],
  ["incorporated_trustees", "Trustees / NGO", "Incorporated trustees for an association, NGO, church or club."],
];
export const entityLabel = (t: CacEntityType | null | undefined) => ENTITY_TYPES.find(([v]) => v === t)?.[1] ?? "Not chosen yet";

export const SETUP_NEEDS = ["Business planning", "Branding", "Store setup", "Operations"];
export const SETUP_STAGES: Array<[string, string]> = [
  ["idea", "Idea stage"],
  ["starting", "Just starting out"],
  ["running", "Already trading"],
  ["growing", "Growing and expanding"],
];

export type DomainKind = "register" | "connect" | "transfer" | "unsure";
export const DOMAIN_KINDS: Array<[DomainKind, string]> = [
  ["register", "Register a new domain"],
  ["connect", "Connect an existing domain"],
  ["transfer", "Transfer a domain"],
  ["unsure", "Not sure yet"],
];

// ── Queries ──────────────────────────────────────────────────────────────

export const serviceKeys = {
  all: ["services"] as const,
  catalog: ["services", "catalog"] as const,
  list: (status: string) => ["services", "requests", status] as const,
  request: (id: string) => ["services", "request", id] as const,
};

export const useServiceCatalog = () => useQuery({ queryKey: serviceKeys.catalog, queryFn: () => api<Catalog>("/services/catalog"), staleTime: 5 * 60_000 });

export const useMyServiceRequests = (status = "", enabled = true) =>
  useQuery({
    enabled,
    queryKey: serviceKeys.list(status),
    queryFn: () => api<{ requests: ServiceRequestRow[]; total: number; page: number; totalPages: number }>("/services/requests", { query: { ...(status ? { status } : {}), limit: 50 } }),
    placeholderData: keepPreviousData,
  });

export const useServiceRequest = (id: string) => useQuery({ queryKey: serviceKeys.request(id), queryFn: () => api<ServiceRequestView>(`/services/requests/${id}`), enabled: Boolean(id) });

function useServiceMutation<TVars, TRes>(fn: (v: TVars) => Promise<TRes>, onDone?: (res: TRes) => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (res) => {
      onDone?.(res);
      void qc.invalidateQueries({ queryKey: serviceKeys.all });
    },
  });
}

export function useCreateServiceRequest() {
  const qc = useQueryClient();
  return useServiceMutation(
    (body: NewServiceRequest) => api<{ message: string; request: ServiceRequestView }>("/services/requests", { method: "POST", body }),
    (res) => qc.setQueryData<ServiceRequestView>(serviceKeys.request(res.request._id), res.request)
  );
}

export function useReplyServiceRequest(id: string) {
  const qc = useQueryClient();
  return useServiceMutation(
    (body: { message: string; attachments?: Attachment[] }) => api<ServiceRequestView>(`/services/requests/${id}/messages`, { method: "POST", body }),
    (res) => qc.setQueryData<ServiceRequestView>(serviceKeys.request(id), res)
  );
}

export function useDeclineQuote(id: string) {
  const qc = useQueryClient();
  return useServiceMutation(
    (body: { reason?: string }) => api<ServiceRequestView>(`/services/requests/${id}/quote/decline`, { method: "POST", body }),
    (res) => qc.setQueryData<ServiceRequestView>(serviceKeys.request(id), res)
  );
}

export const usePayQuote = (id: string) =>
  useMutation({ mutationFn: () => api<{ authorizationUrl: string; reference: string; amount: number; currency: string }>(`/services/requests/${id}/quote/pay`, { method: "POST", body: {} }) });

export function useVerifyQuotePayment(id: string) {
  const qc = useQueryClient();
  return useServiceMutation(
    (reference: string) => api<{ status: "pending" | "success" | "failed" | "abandoned"; message?: string; failureReason?: string | null; request?: ServiceRequestView | null }>(`/services/requests/${id}/quote/verify`, { method: "POST", body: { reference } }),
    (res) => {
      if (res.request) qc.setQueryData<ServiceRequestView>(serviceKeys.request(id), res.request);
    }
  );
}

/** Paystack checkout (a full page redirect; tests replace `go`). */
export const paystackRedirect = { go: (url: string) => browser.go(url) };
