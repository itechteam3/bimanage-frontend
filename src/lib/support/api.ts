import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import type { StatusTone } from "@/components/ui";

// Help & support (Figma 12.05–12.17): tickets, the BiManage team service requests
// and the public help centre (FAQs). Every query key starts with "support".

import type { Attachment } from "@/lib/attachments";
import type { IssueContext } from "./issues";

export type TicketCategory = "billing" | "wallet" | "orders" | "store" | "inventory" | "bisupplynet" | "account" | "technical" | "technical_issue" | "other";
export type TicketPriority = "low" | "medium" | "high";
export type TicketStatus = "open" | "in_progress" | "awaiting_reply" | "resolved" | "closed";
export type TicketFilter = "active" | "resolved" | "closed";

export interface TicketSummary {
  _id: string;
  ticketNumber: string;
  subject: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  relatedReference?: string | null;
  replyCount?: number;
  lastReplyAt?: string | null;
  lastReplyBy?: "user" | "admin" | null;
  createdAt: string;
  updatedAt: string;
}

export interface TicketReply {
  _id: string;
  by: "user" | "admin";
  message: string;
  attachments?: Attachment[];
  createdAt: string;
}

export interface Ticket extends TicketSummary {
  message: string;
  contactEmail?: string | null;
  attachments?: Attachment[];
  replies?: TicketReply[];
  resolvedAt?: string | null;
  closedAt?: string | null;
  /** "Report an issue" tickets: the page, app and device it came from. */
  meta?: { issueContext?: IssueContext | null } | null;
  /** Resolution and feedback (backend #128). Older servers leave these out. */
  statusLabel?: string;
  rating?: { score: number; comment?: string; ratedAt?: string } | null;
  timeline?: TicketTimelineEntry[];
  actions?: TicketActions;
  reopenCount?: number;
  confirmedAt?: string | null;
}

export interface TicketTimelineEntry {
  at: string;
  type: "submitted" | "assigned" | "support_reply" | "your_reply" | "resolved" | "confirmed" | "reopened" | "rated" | "closed" | string;
  title: string;
  detail?: string;
}

export interface TicketActions {
  canConfirm: boolean;
  canReopen: boolean;
  canRate: boolean;
  reopenUntil?: string | null;
}

/** Attachment history (backend #131): files shared on a ticket or in a conversation. */
export type FileKind = "image" | "pdf" | "document" | "spreadsheet" | "other";
export interface SharedFile {
  url: string;
  name: string;
  type?: string;
  size?: number;
  kind: FileKind;
  sharedAt: string | null;
  sharedBy: { name: string; mine: boolean };
  sourceId?: string | null;
}
export interface FileHistory {
  files: SharedFile[];
  total: number;
  page: number;
  totalPages: number;
  counts: Record<FileKind | "all", number>;
  retention?: string;
}

export interface NewTicket {
  subject: string;
  message: string;
  category: TicketCategory;
  priority: TicketPriority;
  relatedReference?: string;
  contactEmail?: string;
  attachments?: Attachment[];
}

export type ServiceType = "custom_website" | "branding" | "social_media_management" | "other";
export type PreferredStart = "asap" | "within_30_days" | "within_90_days" | "flexible";
export type ServiceRequestStatus = "pending" | "reviewed" | "in_progress" | "completed" | "rejected";

export interface ServiceRequest {
  _id: string;
  requestNumber: string;
  projectTitle: string;
  serviceType: ServiceType;
  preferredStart: PreferredStart;
  businessName?: string | null;
  contactEmail: string;
  contactPhone?: string | null;
  description: string;
  brandMaterials?: string | null;
  referenceFiles?: Attachment[];
  budget?: string | null;
  timeline?: string | null;
  status: ServiceRequestStatus;
  createdAt: string;
  updatedAt?: string;
}

export interface NewServiceRequest {
  projectTitle: string;
  serviceType: ServiceType;
  preferredStart: PreferredStart;
  businessName?: string;
  contactEmail: string;
  contactPhone?: string;
  description: string;
  brandMaterials?: string;
  referenceFiles?: Attachment[];
  budget?: string;
  timeline?: string;
}

export interface Faq {
  _id: string;
  /** Stable id for written articles (links use it); admin articles have none. */
  slug?: string | null;
  question: string;
  /** One line under the title (optional). */
  summary?: string;
  /** Markdown-lite: steps, bullets, **bold**, [links](/path). */
  answer: string;
  category: string;
  readMinutes?: number;
  helpfulCount?: number;
  updatedAt?: string;
}

// ── Labels ───────────────────────────────────────────────────────────────

export const TICKET_CATEGORIES: Array<[TicketCategory, string]> = [
  ["billing", "Subscription & billing"],
  ["wallet", "Wallet and payouts"],
  ["orders", "Orders"],
  ["store", "Online store"],
  ["inventory", "Inventory"],
  ["bisupplynet", "BiSupplyNet & escrow"],
  ["account", "Account"],
  ["technical", "Technical problem"],
  ["other", "Other"],
];
export const PRIORITIES: Array<[TicketPriority, string]> = [
  ["low", "Low"],
  ["medium", "Normal"],
  ["high", "High"],
];
export const TICKET_STATUS: Record<TicketStatus, { label: string; tone: StatusTone }> = {
  open: { label: "Awaiting support", tone: "neutral" },
  in_progress: { label: "In progress", tone: "neutral" },
  awaiting_reply: { label: "Waiting for your reply", tone: "warning" },
  resolved: { label: "Resolved", tone: "success" },
  closed: { label: "Closed", tone: "neutral" },
};
export const SERVICE_TYPES: Array<[ServiceType, string]> = [
  ["custom_website", "Custom website development"],
  ["branding", "Branding"],
  ["social_media_management", "Social media management"],
  ["other", "Other"],
];
export const PREFERRED_STARTS: Array<[PreferredStart, string]> = [
  ["asap", "As soon as possible"],
  ["within_30_days", "Within 30 days"],
  ["within_90_days", "Within 90 days"],
  ["flexible", "Flexible"],
];
export const REQUEST_STATUS: Record<ServiceRequestStatus, { label: string; tone: StatusTone }> = {
  pending: { label: "Received", tone: "neutral" },
  reviewed: { label: "Reviewed", tone: "neutral" },
  in_progress: { label: "In progress", tone: "neutral" },
  completed: { label: "Completed", tone: "success" },
  rejected: { label: "Not taken on", tone: "danger" },
};

const lookup = <K extends string>(list: Array<[K, string]>, key: string | null | undefined) =>
  list.find(([k]) => k === key)?.[1] ?? (key ? key.charAt(0).toUpperCase() + key.slice(1).replace(/_/g, " ") : "");
export const categoryLabel = (c?: string | null) => lookup(TICKET_CATEGORIES, c);

// Help centre topics (backend FAQ.CATEGORIES; labels match the backend's
// utils/helpArticles.js CATEGORY_LABELS and the "Popular help topics" cards).
export const HELP_CATEGORIES: Array<[string, string]> = [
  ["getting_started", "Getting started"],
  ["billing", "Subscription & billing"],
  ["orders", "Order management"],
  ["store", "Store setup"],
  ["bisupplynet", "BiSupplyNet & escrow"],
  ["wallet", "Wallet & payouts"],
  ["inventory", "Inventory"],
  ["invoices", "Invoices"],
  ["customers", "Customers"],
  ["projects", "Projects & team"],
  ["reports", "Reports"],
  ["messages", "Messages & notifications"],
  ["feli", "FELI"],
  ["account", "Account & security"],
  ["technical", "Technical problems"],
];
export const helpCategoryLabel = (c?: string | null) => lookup(HELP_CATEGORIES, c);
export const priorityLabel = (p?: string | null) => lookup(PRIORITIES, p);
export const serviceLabel = (s?: string | null) => lookup(SERVICE_TYPES, s);
export const startLabel = (s?: string | null) => lookup(PREFERRED_STARTS, s);
export const ticketStatus = (s: string) => TICKET_STATUS[s as TicketStatus] ?? { label: s, tone: "neutral" as StatusTone };
export const requestStatus = (s: string) => REQUEST_STATUS[s as ServiceRequestStatus] ?? { label: s, tone: "neutral" as StatusTone };

// ── Queries ──────────────────────────────────────────────────────────────

export const supportKeys = {
  all: ["support"] as const,
  tickets: ["support", "tickets"] as const,
  ticketList: (status: string, page: number, limit: number) => ["support", "tickets", "list", status, page, limit] as const,
  ticket: (id: string) => ["support", "tickets", "detail", id] as const,
  requests: ["support", "service-requests"] as const,
  requestList: (page: number, limit: number) => ["support", "service-requests", "list", page, limit] as const,
  request: (id: string) => ["support", "service-requests", "detail", id] as const,
  faqs: ["support", "faqs"] as const,
  faqList: (q: string, category: string) => ["support", "faqs", "list", q, category] as const,
  faq: (id: string) => ["support", "faqs", "detail", id] as const,
};

export const useTickets = ({ status, page = 1, limit = 10 }: { status?: TicketFilter | ""; page?: number; limit?: number } = {}) =>
  useQuery({
    queryKey: supportKeys.ticketList(status ?? "", page, limit),
    queryFn: () => api<{ tickets: TicketSummary[]; total: number; page: number; totalPages: number }>("/support/tickets", { query: { status: status || undefined, page, limit } }),
    placeholderData: keepPreviousData,
  });
export const useTicket = (id: string) => useQuery({ queryKey: supportKeys.ticket(id), queryFn: () => api<Ticket>(`/support/tickets/${encodeURIComponent(id)}`), enabled: Boolean(id) });

export const useServiceRequests = ({ page = 1, limit = 10 }: { page?: number; limit?: number } = {}) =>
  useQuery({
    queryKey: supportKeys.requestList(page, limit),
    queryFn: () => api<{ requests: ServiceRequest[]; total: number; page: number; totalPages: number }>("/support/service-requests", { query: { page, limit } }),
    placeholderData: keepPreviousData,
  });
export const useServiceRequest = (id: string) =>
  useQuery({ queryKey: supportKeys.request(id), queryFn: () => api<ServiceRequest>(`/support/service-requests/${encodeURIComponent(id)}`), enabled: Boolean(id) });

/** Public: works signed out. */
export const useFaqs = (q: string, category: string) =>
  useQuery({
    queryKey: supportKeys.faqList(q, category),
    queryFn: () => api<Faq[]>("/support/faqs", { query: { q: q || undefined, category: category || undefined }, auth: false }),
    placeholderData: keepPreviousData,
  });
export const useFaq = (id: string) => useQuery({ queryKey: supportKeys.faq(id), queryFn: () => api<Faq>(`/support/faqs/${encodeURIComponent(id)}`, { auth: false }), enabled: Boolean(id) });

// ── Mutations ────────────────────────────────────────────────────────────

export function useCreateTicket() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: NewTicket) => api<{ message: string; ticket: Ticket }>("/support/tickets", { method: "POST", body }),
    onSuccess: (res) => {
      qc.setQueryData(supportKeys.ticket(res.ticket._id), res.ticket);
      void qc.invalidateQueries({ queryKey: supportKeys.tickets });
    },
  });
}

export function useReplyTicket(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { message: string; attachments?: Attachment[] }) => api<Ticket>(`/support/tickets/${encodeURIComponent(id)}/reply`, { method: "POST", body }),
    // The reply returns the raw ticket; refetch the full view (timeline, actions).
    onSuccess: () => void qc.invalidateQueries({ queryKey: supportKeys.tickets }),
  });
}

export function useCloseTicket(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<Ticket | { message: string }>(`/support/tickets/${encodeURIComponent(id)}/close`, { method: "POST" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: supportKeys.tickets }),
  });
}

type TicketResult = { message: string; ticket?: Ticket };
function useTicketAction<B>(id: string, path: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: B) => api<TicketResult>(`/support/tickets/${encodeURIComponent(id)}/${path}`, { method: "POST", body }),
    onSuccess: (r) => {
      if (r?.ticket?._id) qc.setQueryData(supportKeys.ticket(id), r.ticket);
      void qc.invalidateQueries({ queryKey: supportKeys.tickets });
    },
  });
}
/** "Yes, it's fixed": closes a resolved ticket, optionally with a rating. */
export const useConfirmTicket = (id: string) => useTicketAction<{ score?: number; comment?: string }>(id, "confirm");
/** "It's not fixed": back to support with the reason. */
export const useReopenTicket = (id: string) => useTicketAction<{ reason: string }>(id, "reopen");
/** Rate the support once the ticket is resolved. */
export const useRateTicket = (id: string) => useTicketAction<{ score: number; comment?: string }>(id, "rate");

/** Files shared on a ticket (newest first). */
export function useTicketFiles(id: string, query: { kind?: FileKind | ""; q?: string; page?: number }, enabled = true) {
  const params = new URLSearchParams();
  if (query.kind) params.set("kind", query.kind);
  if (query.q) params.set("q", query.q);
  if (query.page && query.page > 1) params.set("page", String(query.page));
  const qs = params.toString();
  return useQuery({
    queryKey: [...supportKeys.ticket(id), "files", query],
    queryFn: () => api<FileHistory>(`/support/tickets/${encodeURIComponent(id)}/attachments${qs ? `?${qs}` : ""}`),
    enabled: enabled && Boolean(id),
    placeholderData: keepPreviousData,
  });
}

export function useCreateServiceRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: NewServiceRequest) => api<{ message: string; request: ServiceRequest }>("/support/service-requests", { method: "POST", body }),
    onSuccess: (res) => {
      qc.setQueryData(supportKeys.request(res.request._id), res.request);
      void qc.invalidateQueries({ queryKey: supportKeys.requests });
    },
  });
}

export function useVoteFaq(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (helpful: boolean) => api<{ message?: string; helpfulCount?: number; alreadyVoted?: boolean }>(`/support/faqs/${encodeURIComponent(id)}/helpful`, { method: "POST", body: { helpful } }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: supportKeys.faq(id) }),
  });
}
