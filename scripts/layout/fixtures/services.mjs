// Start a Business (BiTechTeam launch services) fixtures for the layout check:
// a custom domain request with a quote waiting for payment, and the admin queue.
const now = Date.now();
const iso = (h) => new Date(now + h * 3600e3).toISOString();
const STATUSES = [
  ["submitted", "Request submitted"],
  ["awaiting_team", "Awaiting BiTechTeam response"],
  ["awaiting_customer", "Awaiting your information"],
  ["quote_sent", "Quote sent / Awaiting payment"],
  ["processing", "In progress"],
  ["completed", "Completed"],
  ["unable_to_proceed", "Unable to proceed"],
].map(([value, label]) => ({ value, label }));
const DOMAIN = {
  name: "diorfactoryenterprises.com.ng",
  alreadyOwned: false,
  owner: { name: "Dior Factory Enterprises Limited", email: "samuel.adebayo@diorfactoryenterprises.com.ng" },
  registrar: "Whogohost",
  dns: { nameservers: ["ns1.whogohost.com", "ns2.whogohost.com"], records: [{ type: "CNAME", host: "shop", value: "cname.vercel-dns.com", ttl: 3600 }, { type: "TXT", host: "@", value: "bimanage-verify=7f2c1a9e4b8d3f6a0c5e2b9d1a7f4c3e", ttl: null }], notes: "" },
  registeredAt: null,
  renewalDate: null,
  ownershipNote: "The domain is registered in your name or your business's name. You always keep ownership.",
};
const QUOTE = { version: 1, items: [{ description: "Domain registration for one year (.com.ng)", amount: 15000 }, { description: "Connection to your BiManage store and DNS setup", amount: 10000 }], total: 25000, currency: "NGN", note: "Includes a check that the store loads on the new address.", status: "sent", sentAt: iso(-20), declinedAt: null, declinedReason: "", paidAt: null };
const TIMELINE = [
  { _id: "e1", type: "submitted", by: "you", status: "submitted", statusLabel: "Request submitted", message: "Register diorfactoryenterprises.com.ng and connect it to my store.", attachments: [], documents: [], amount: null, at: iso(-30) },
  { _id: "e2", type: "status", by: "BiTechTeam", status: "awaiting_team", statusLabel: "Awaiting BiTechTeam response", message: "", attachments: [], documents: [], amount: null, at: iso(-28) },
  { _id: "e3", type: "message", by: "BiTechTeam", status: null, statusLabel: null, message: "Good news: the domain is available. A quote follows shortly.", attachments: [], documents: [], amount: null, at: iso(-24) },
  { _id: "e4", type: "quote_sent", by: "BiTechTeam", status: "quote_sent", statusLabel: "Quote sent / Awaiting payment", message: "", attachments: [], documents: [], amount: 25000, at: iso(-20) },
];
const VIEW = {
  _id: "sr1",
  requestNumber: "SVC-2026-0007",
  serviceType: "domain",
  serviceLabel: "Custom domain help",
  status: "quote_sent",
  statusLabel: "Quote sent / Awaiting payment",
  businessName: "Dior Factory Enterprises Limited",
  contactEmail: "samuel.adebayo@diorfactoryenterprises.com.ng",
  contactPhone: "+234 803 555 0190",
  description: "Assistance: Register a new domain\n\nRegister diorfactoryenterprises.com.ng and connect it to my store.",
  attachments: [{ url: "https://example.com/logo.png", name: "dior-factory-logo-final-version-2026.png", type: "image/png", size: 120000 }],
  cac: null,
  domain: DOMAIN,
  setup: null,
  infoRequest: null,
  quote: QUOTE,
  refundInProgress: false,
  unableReason: "",
  actions: { reply: true, pay: true, declineQuote: true },
  timeline: TIMELINE,
  completedAt: null,
  createdAt: iso(-30),
  updatedAt: iso(-20),
};
const ROW = (id, type, label, status, statusLabel, extra = {}) => ({ _id: id, requestNumber: `SVC-2026-00${id.slice(2).padStart(2, "0")}`, serviceType: type, serviceLabel: label, status, statusLabel, domainName: type === "domain" ? DOMAIN.name : null, quoteTotal: status === "quote_sent" ? 25000 : null, createdAt: iso(-30), updatedAt: iso(-20), ...extra });
const ROWS = [ROW("sr1", "domain", "Custom domain help", "quote_sent", "Quote sent / Awaiting payment"), ROW("sr2", "cac", "CAC business registration", "awaiting_customer", "Awaiting your information"), ROW("sr3", "business_setup", "Business set-up help", "submitted", "Request submitted")];
const FR = (state, h) => ({ targetHours: 48, dueAt: iso(h), respondedAt: state === "met" ? iso(-28) : null, state, overdue: state === "overdue" });
const ADMIN_ROWS = ROWS.map((r, i) => ({ ...r, businessName: "Dior Factory Enterprises Limited", contactEmail: VIEW.contactEmail, assignedTo: i === 0 ? { _id: "a1", name: "Ada Okonkwo-Bello", email: "ada@bitechteam.test", avatar: null } : null, overdue: i === 2, firstResponse: i === 2 ? FR("overdue", -3) : i === 1 ? FR("on_track", 20) : FR("met", 18), quoteTotal: r.quoteTotal, quoteStatus: r.status === "quote_sent" ? "sent" : null, refundOwed: false }));
const ADMIN_TIMELINE = TIMELINE.map((e) => ({ ...e, by: e.by === "you" ? "customer" : "team", actorName: e.by === "you" ? "Samuel Adebayo" : "Ada Okonkwo-Bello", visibility: "customer", internal: false, from: null, reference: null }));
ADMIN_TIMELINE.splice(2, 0, { _id: "e9", type: "note", by: "team", actorName: "Ada Okonkwo-Bello", visibility: "internal", internal: true, from: null, status: null, statusLabel: null, message: "Checked availability with the registrar. Price confirmed.", attachments: [], documents: [], amount: null, reference: null, at: iso(-25) });
const ADMIN_VIEW = {
  ...VIEW,
  business: "u1",
  user: { _id: "u9", name: "Samuel Adebayo", email: VIEW.contactEmail },
  assignedTo: ADMIN_ROWS[0].assignedTo,
  assignedAt: iso(-28),
  firstResponse: FR("met", 18),
  quote: { ...QUOTE, paymentReference: null },
  refunds: [{ _id: "rf1", reference: "BMSVC-1a2b3c4d", amount: 25000, reason: "duplicate_payment", status: "owed", recordedAt: iso(-2), settledAt: null, note: "" }],
  domain: { ...DOMAIN, reminded30At: null, reminded7At: null },
  timeline: ADMIN_TIMELINE,
};

export const SERVICES_ROUTES = {
  "GET /api/services/catalog": {
    services: [
      { type: "cac", label: "CAC business registration", available: true, note: "CAC registration is filed with the Corporate Affairs Commission by an authorised agent working with BiTechTeam.", unavailableMessage: null },
      { type: "domain", label: "Custom domain help", available: true, note: DOMAIN.ownershipNote, unavailableMessage: null },
      { type: "business_setup", label: "Business set-up help", available: true, note: "Get help setting up your business from the Launch Hub.", unavailableMessage: null },
    ],
    statuses: STATUSES,
    firstResponseHours: 48,
    paymentsAvailable: true,
  },
  "GET /api/services/requests": { requests: ROWS, total: ROWS.length, page: 1, totalPages: 1 },
  "GET /api/services/requests/sr1": VIEW,
  "GET /api/admin/services/requests": { requests: ADMIN_ROWS, total: ADMIN_ROWS.length, page: 1, totalPages: 1, counts: { submitted: 1, awaiting_team: 0, awaiting_customer: 1, quote_sent: 1, processing: 0, completed: 4, unable_to_proceed: 1, open: 3, all: 8, overdue: 1 } },
  "GET /api/admin/services/requests/sr1": ADMIN_VIEW,
  "GET /api/admin/services/settings": { cacEnabled: true },
};
