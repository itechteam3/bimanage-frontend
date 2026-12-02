// Guided tours (coach marks): short, friendly steps that point at each key
// feature the first time someone opens a page. Progress is saved per person,
// per page, on the server (GET/PUT /api/tours), so a finished tour doesn't come
// back on another device. Bump a tour's `version` to show it again after the
// page changes meaningfully.
//
// Steps find their target on the page by a heading, a card label, a button or
// link's text, a nav link, or a CSS selector. A step whose target isn't on the
// page (hidden by role, plan or an empty state) is left out, so the counter
// (1/5) always matches what the person sees. A step without a target is shown
// in the middle of the screen.

export interface TourTarget {
  /** A heading (h1–h3) in the page that starts with this text; its card is highlighted. */
  heading?: string;
  /** A card whose label is exactly this text (KPI cards, summary rows). */
  label?: string;
  /** A button or link in the page whose text contains this. */
  text?: string;
  /** Any element (page-wide), e.g. the help button. */
  selector?: string;
}

export interface TourStep {
  target?: TourTarget;
  title: string;
  body: string;
}

export interface Tour {
  /** Saved under this key; lowercase letters, numbers and "-". */
  id: string;
  /** The page's path (exact). */
  paths: string[];
  /** Shown in the help menu: "Show me around: Dashboard". */
  name: string;
  version: number;
  steps: TourStep[];
}

const HELP: TourStep = {
  target: { selector: '[data-tour="help"]' },
  title: "Help is always here",
  body: "Open Help and choose “Show me around” to see this tour again on any page.",
};

export const TOURS: Tour[] = [
  {
    id: "dashboard",
    paths: ["/dashboard"],
    name: "Dashboard",
    // v2: the channel dashboard (03.03-03.07). v3: six-area menu, checklist, Ctrl+K.
    version: 3,
    steps: [
      { title: "Welcome to your dashboard", body: "This is your business at a glance. Here's a quick look around: it takes under a minute." },
      { target: { selector: 'nav[aria-label="Main"] [data-nav-area="sell"]' }, title: "Six areas", body: "The menu is grouped into Start, Source, Sell, Manage, Understand and Grow. Tap a heading to fold an area away." },
      { target: { selector: "[data-checklist-card]" }, title: "Getting started", body: "Your next setup steps, grouped the same way. Hide this card any time; the full list stays under Start." },
      { target: { selector: '[data-tour="search"]' }, title: "Find anything", body: "Search products, customers, orders and pages. On a computer, press Ctrl+K." },
      { target: { selector: '[data-app-main] [role="tablist"]' }, title: "Pick what to see", body: "All channels, retail or wholesale. This only changes the view, never your selling settings." },
      { target: { heading: "Revenue trend" }, title: "How sales are moving", body: "Revenue over the period you choose, retail and wholesale side by side." },
      { target: { heading: "Operational signals" }, title: "What needs attention", body: "Low stock, which channel leads, and what to look at next." },
      { target: { heading: "Recent orders" }, title: "Latest orders", body: "Your newest orders from every channel. Tap one to open it." },
      { target: { heading: "Next best steps" }, title: "Next best steps", body: "Shortcuts to the reports, stock and actions that matter most right now." },
      HELP,
    ],
  },
  {
    id: "inventory",
    paths: ["/inventory"],
    name: "Inventory",
    version: 1,
    steps: [
      { title: "Your inventory", body: "Everything you stock, how much it's worth and what's running low." },
      { target: { label: "Total products" }, title: "Stock at a glance", body: "Total products, stock value, and how many are low or sold out." },
      { target: { text: "Inventory products" }, title: "All your products", body: "See, search and edit every product, and adjust stock quantities." },
      { target: { text: "Barcode lookup" }, title: "Find by barcode", body: "Scan with your phone or laptop camera, use a barcode scanner, or type the code." },
      { target: { heading: "Stock health" }, title: "What needs attention", body: "Products that are sold out or running low, sold-out first." },
      HELP,
    ],
  },
  {
    id: "sales",
    paths: ["/sales"],
    name: "Sales",
    version: 1,
    steps: [
      { title: "Your sales", body: "Know what's selling and who has paid, all in one place." },
      { target: { label: "Revenue" }, title: "Sales numbers", body: "Revenue, orders, open invoices and low stock for your business." },
      { target: { heading: "Recent sales activity" }, title: "Latest sales", body: "Your most recent orders, newest first." },
      { target: { text: "Create an order" }, title: "Record a sale", body: "Create an order in seconds. Stock updates by itself." },
      { target: { text: "Create invoice" }, title: "Send an invoice", body: "Bill a customer and follow the payment until it's paid." },
      HELP,
    ],
  },
  {
    id: "orders",
    paths: ["/orders"],
    name: "Orders",
    version: 1,
    steps: [
      { title: "Your orders", body: "Every sale, payment and delivery in one place." },
      { target: { selector: '[data-app-main] [role="search"]' }, title: "Find any order", body: "Search by order number, customer or product." },
      { target: { selector: '[data-app-main] [aria-label="Filter by status"]' }, title: "Filter by status", body: "See only orders awaiting payment, still to fulfil, or completed." },
      { target: { text: "Create order" }, title: "Record a new sale", body: "Pick products (or scan their barcodes), the customer and how they paid." },
      HELP,
    ],
  },
  {
    id: "invoices",
    paths: ["/invoices"],
    name: "Invoices",
    version: 1,
    steps: [
      { title: "Your invoices", body: "Follow every invoice from draft to paid." },
      { target: { text: "Create invoice" }, title: "Create an invoice", body: "Add items, tax and the client, then email it or download a PDF." },
      { target: { selector: '[data-app-main] [aria-label="Filter by status"]' }, title: "Filter by status", body: "See drafts, sent, overdue or paid invoices." },
      { target: { selector: '[data-app-main] [aria-label="Invoice preview"]' }, title: "Preview", body: "See exactly what your client will get before you send it." },
      HELP,
    ],
  },
  {
    id: "customers",
    paths: ["/customers"],
    name: "Customers",
    version: 1,
    steps: [
      { title: "Your customers", body: "Everyone you sell to, with their orders and how much they've spent." },
      { target: { label: "Total customers" }, title: "Customers at a glance", body: "How many customers you have, who's new this month and who keeps coming back." },
      { target: { selector: '[data-app-main] [role="search"]' }, title: "Find a customer", body: "Search by name, email or phone number." },
      { target: { text: "Add customer" }, title: "Add a customer", body: "Save their details once and use them on orders and invoices." },
      HELP,
    ],
  },
  {
    id: "store",
    paths: ["/store"],
    name: "Online store",
    version: 2,
    steps: [
      { title: "Your online store", body: "Sell online with your own store page. Everything you need to set it up is here." },
      { target: { heading: "Store readiness" }, title: "Get ready to publish", body: "Finish the required steps, then publish your store for customers to see." },
      { target: { label: "Completion" }, title: "Your progress", body: "How far along your store is, its products, template and status." },
      { target: { selector: '[data-app-main] nav[aria-label="Online store"] a[href="/store/channels"]' }, title: "Retail, wholesale or both", body: "Choose how customers shop: a public retail store, a wholesale portal for approved business buyers, or both from one catalogue." },
      { target: { heading: "Next actions" }, title: "What to do next", body: "Suggestions to get more from your store." },
      HELP,
    ],
  },
  {
    id: "store-channels",
    paths: ["/store/channels"],
    name: "Store channels",
    version: 1,
    steps: [
      { target: { heading: "Choose how customers can shop" }, title: "Pick your channels", body: "Retail for individual customers, wholesale for business buyers, or both. Your products and stock stay in one place." },
      { target: { heading: "One account. Two experiences." }, title: "Everything stays connected", body: "Orders, customers and reports stay together whichever channels you choose." },
      { target: { text: "Save & continue" }, title: "Save and set the rules", body: "Next you'll set retail checkout or wholesale rules like minimum quantities and volume prices." },
      HELP,
    ],
  },
  {
    id: "store-channel-visibility",
    paths: ["/store/products/channels"],
    name: "Product channel visibility",
    version: 1,
    steps: [
      { target: { heading: "Catalogue channel visibility" }, title: "Where each product sells", body: "Tap Retail or Wholesale on a product to show or hide it in that channel." },
      { target: { selector: '[data-app-main] input[type="checkbox"]' }, title: "Change many at once", body: "Tick several products to show or hide them together." },
      { target: { text: "Channel details" }, title: "Wholesale prices", body: "Set a product's wholesale price, minimum order and volume tiers here." },
      HELP,
    ],
  },
  {
    id: "store-wholesale-settings",
    paths: ["/store/channels/wholesale"],
    name: "Wholesale settings",
    version: 1,
    steps: [
      { target: { heading: "Wholesale buyer access" }, title: "Your wholesale rules", body: "Choose who can buy, and set minimum quantities, case packs and volume prices." },
      { target: { heading: "Wholesale rules at a glance" }, title: "What buyers will see", body: "A quick summary of the rules buyers must meet." },
      { target: { text: "Buyers and publishing" }, title: "Buyers and publishing", body: "Approve buyers and publish your wholesale portal from here." },
      HELP,
    ],
  },
  {
    id: "store-wholesale-buyers",
    paths: ["/store/wholesale/buyers"],
    name: "Wholesale buyers",
    version: 1,
    steps: [
      { target: { heading: "Buyer access" }, title: "Who can buy wholesale", body: "Businesses that apply on your wholesale portal wait here. Approve them to show your wholesale prices." },
      { target: { text: "Invite buyer" }, title: "Invite a buyer", body: "Send a business an email invitation. They sign in with a code, no password needed." },
      { target: { heading: "How buyer access works" }, title: "Share your portal", body: "Copy your wholesale portal link to send to business customers." },
      HELP,
    ],
  },
  {
    id: "store-wholesale-publish",
    paths: ["/store/wholesale/publish"],
    name: "Publish wholesale portal",
    version: 1,
    steps: [
      { target: { heading: "Publishing checklist" }, title: "Get ready to publish", body: "Each step shows what's done and what still needs attention, with a button to fix it." },
      { target: { heading: "Channel publishing" }, title: "Go live", body: "Publish when every step is done. You can unpublish any time; orders and buyers stay." },
      HELP,
    ],
  },
  {
    id: "wallet",
    paths: ["/wallet"],
    name: "Wallet",
    version: 1,
    steps: [
      { title: "Your wallet", body: "Money from your online store lands here, ready to pay out to your bank." },
      { target: { label: "Available" }, title: "Ready to withdraw", body: "Money you can pay out to your bank account now." },
      { target: { label: "On hold" }, title: "On hold", body: "Earnings wait here until the order is completed, or 7 days after delivery." },
      { target: { text: "Request payout" }, title: "Pay yourself", body: "Send your available balance to your bank. You'll see the fee before you confirm." },
      { target: { heading: "Transaction activity" }, title: "Money in and out", body: "Every payment, fee and payout, with its status." },
      HELP,
    ],
  },
  {
    id: "projects",
    paths: ["/projects"],
    name: "Projects",
    version: 1,
    steps: [
      { title: "Your projects", body: "Plan work, share tasks with your team and keep deadlines in view." },
      { target: { label: "Active projects" }, title: "Work at a glance", body: "Active projects, tasks in progress and what's coming up." },
      { target: { selector: '[data-app-main] [aria-label="Project views"]' }, title: "Switch views", body: "See your projects as a list, a board or a calendar." },
      { target: { heading: "Projects in progress" }, title: "Projects in progress", body: "Open a project to add tasks, assign people and set due dates." },
      HELP,
    ],
  },
  {
    id: "team",
    paths: ["/settings/team"],
    name: "Team",
    version: 1,
    steps: [
      { title: "Your team", body: "Control who works with your business and what each person can see and do." },
      { target: { text: "Invite teammate" }, title: "Invite a teammate", body: "Send an invite by email and choose their role." },
      { target: { selector: "[data-app-main] table, [data-app-main] ul[aria-label]" }, title: "People and roles", body: "Change someone's role or permissions, or remove them, at any time." },
      HELP,
    ],
  },
  {
    id: "feli",
    paths: ["/feli"],
    name: "FELI",
    version: 1,
    steps: [
      { title: "Meet FELI", body: "Your business AI assistant: ask about your sales, stock or how to do something in BiManage." },
      { target: { selector: '[data-app-main] [aria-label="Suggested questions"]' }, title: "Not sure what to ask?", body: "Tap a suggested question to get started." },
      { target: { selector: '[data-app-main] [aria-label="Chat with FELI"]' }, title: "Chat with FELI", body: "Type your question here. FELI answers using your business data." },
      { target: { selector: '[data-app-main] [aria-label="Suggestions to review"]' }, title: "Suggestions to review", body: "Drafts FELI prepares for you. Nothing is sent until you approve it." },
      HELP,
    ],
  },
  {
    id: "feli-data-access",
    paths: ["/feli/data-access"],
    name: "What FELI can see",
    version: 1,
    steps: [
      { target: { heading: "Data areas" }, title: "You decide what FELI uses", body: "Each area is a part of your business FELI can read to answer questions, like sales or stock." },
      { target: { text: "Customer phone numbers and emails are never shared with FELI." }, title: "Contact details stay private", body: "FELI only sees customer names and totals, never phone numbers or emails." },
      { target: { heading: "Access controls" }, title: "Roles still apply", body: "A teammate's FELI never sees more than their own role allows, even when an area is on." },
      HELP,
    ],
  },
  {
    id: "feli-history",
    paths: ["/feli/history"],
    name: "FELI action history",
    version: 1,
    steps: [
      { target: { heading: "History" }, title: "Everything FELI did", body: "Each time FELI used your data or suggested an action, it's recorded here with the outcome." },
      { target: { selector: '[data-app-main] [role="group"][aria-label="Show"]' }, title: "Filter the list", body: "Show only the data FELI used, or only actions like invoices and support tickets." },
      { target: { heading: "Action controls" }, title: "You stay in charge", body: "FELI drafts; nothing is sent or changed until you approve it." },
      HELP,
    ],
  },
  {
    id: "social-media",
    paths: ["/social"],
    name: "Social media automation",
    version: 1,
    steps: [
      { title: "Coming soon", body: "Social media automation is planned for a later release. Nothing is posted from BiManage yet." },
      { target: { heading: "What to expect" }, title: "What's planned", body: "A content calendar, a publishing queue and performance insights, all in one place." },
      { target: { heading: "Notify me" }, title: "Get told first", body: "Join the list and we'll email you the day it opens. Pick the channels you use if you like." },
      HELP,
    ],
  },
  {
    id: "future-features",
    paths: ["/future-features"],
    name: "Future features",
    version: 1,
    steps: [
      { title: "What's next", body: "Planned BiManage experiences live here. Timing is announced when plans are confirmed." },
      { target: { heading: "Upcoming experiences" }, title: "Take a look", body: "Open a card to see what's planned and register your interest." },
      HELP,
    ],
  },
  {
    id: "international-sourcing",
    paths: ["/source/international"],
    name: "International sourcing",
    version: 1,
    steps: [
      { title: "Coming soon", body: "International manufacturer sourcing is on its way. Register now and the BiManage team will contact you when it opens." },
      { target: { heading: "What to expect" }, title: "What's planned", body: "Find manufacturers, check their details and prepare larger sourcing requests." },
      { target: { heading: "Register your interest" }, title: "Import or supply", body: "Wholesalers who want to import and manufacturers who want to supply can both sign up here." },
      HELP,
    ],
  },
  {
    id: "bisupplynet",
    // /bisupplynet sends buyers here.
    paths: ["/bisupplynet/suppliers"],
    name: "BiSupplyNet",
    version: 2,
    steps: [
      { title: "Welcome to BiSupplyNet", body: "Buy stock from verified suppliers. Your payment is held safely until the order arrives." },
      { target: { selector: '[data-app-main] [role="search"], [data-app-main] form' }, title: "Find the right supplier", body: "Filter by category, state and trust score, or search by name." },
      { target: { heading: "Suppliers for your next restock" }, title: "Verified suppliers", body: "Every supplier here is checked by the BiManage team. Open one to see their products and reviews." },
      { target: { text: "Browse products" }, title: "Browse products", body: "Compare wholesale prices across suppliers. Bigger orders can unlock cheaper bulk prices." },
      HELP,
    ],
  },
  {
    id: "bisupplynet-checkout",
    paths: ["/bisupplynet/checkout/:productId"],
    name: "Buying from a supplier",
    version: 1,
    steps: [
      { title: "Buy stock from a supplier", body: "Choose a quantity, add delivery details and pay into protected escrow." },
      { target: { selector: '[data-app-main] input[name="quantity"]' }, title: "Choose your quantity", body: "Start from the minimum order. Your price and total update as you type." },
      { target: { selector: '[data-app-main] [aria-label="Price tiers"]' }, title: "Bulk prices", body: "Order more to pay less per unit. Your current price is marked." },
      { target: { text: "Review procurement order" }, title: "Review and pay", body: "Check the total, then pay. The supplier is paid only after delivery." },
      HELP,
    ],
  },
  {
    id: "bisupplynet-listings",
    paths: ["/bisupplynet/sell/listings"],
    name: "Wholesale listings",
    version: 1,
    steps: [
      { title: "Your wholesale listings", body: "Publish products for other businesses, with a minimum order and bulk prices." },
      { target: { text: "Add product listing" }, title: "Add a listing", body: "Set the base price, minimum order, stock and up to 5 cheaper price tiers." },
      { target: { heading: "Your wholesale catalogue" }, title: "Your catalogue", body: "Edit, hide or delete listings. Hidden listings can't be ordered; open orders carry on." },
      HELP,
    ],
  },
  {
    id: "bisupplynet-receive",
    paths: ["/bisupplynet/orders/:id/receive"],
    name: "Receive and allocate stock",
    version: 1,
    steps: [
      { title: "Receive your goods", body: "Check the delivery, then add what you accepted to your inventory in one step." },
      { target: { heading: "Received quantity" }, title: "Count what arrived", body: "Enter the units in good condition. Report anything missing or damaged on the order." },
      { target: { heading: "Allocate to your selling channels" }, title: "Choose where it sells", body: "Retail, wholesale or both, from one shared stock balance. Set prices now or later." },
      { target: { text: "Review received stock" }, title: "Add to inventory", body: "Check the summary, then add the stock. Each order can be added once." },
      HELP,
    ],
  },
  {
    id: "bisupplynet-supplier-workspace",
    // /bisupplynet/sell sends verified suppliers here (Figma "Supplier workspace").
    paths: ["/bisupplynet/sell/earnings"],
    name: "Supplier workspace",
    version: 1,
    steps: [
      { title: "Your supplier workspace", body: "Your trust score, orders, money held for buyers and payouts, in one place." },
      { target: { label: "Trust score" }, title: "Trust score", body: "Buyers see this. Fast fulfilment and good reviews raise it; unfulfilled orders lower it." },
      { target: { label: "Escrow held" }, title: "Money held safely", body: "A buyer's payment is held until they confirm delivery, then it's released to you." },
      { target: { heading: "Recent supplier activity" }, title: "Recent activity", body: "Paid orders and where each payment is. Open one to see the order." },
      { target: { text: "Manage supplier orders" }, title: "Manage your orders", body: "Update fulfilment within 48 hours of payment to keep your trust score healthy." },
      HELP,
    ],
  },
  {
    id: "bisupplynet-supplier-apply",
    paths: ["/bisupplynet/sell/apply"],
    name: "Apply as a supplier",
    version: 2,
    steps: [
      { title: "Sell on BiSupplyNet", body: "Apply once with your business details. The BiManage team verifies every supplier before buyers can order." },
      { target: { text: "Verification guide" }, title: "How verification works", body: "Read what's checked, how your profile score works and when you're approved straight away." },
      { target: { heading: "Supplier verification" }, title: "Your business details", body: "Add your CAC number and a document that proves the business is registered. Complete details score higher." },
      { target: { text: "Submit supplier application" }, title: "Send it for review", body: "We'll let you know the result. If we need more, you can update and send it again." },
      HELP,
    ],
  },
  {
    id: "bisupplynet-orders",
    paths: ["/bisupplynet/orders"],
    name: "My wholesale orders",
    version: 1,
    steps: [
      { title: "Your supplier orders", body: "Every order you placed on BiSupplyNet, with where your payment is." },
      { target: { selector: '[data-app-main] [aria-label="Your wholesale orders"]' }, title: "Track each order", body: "Open an order to follow delivery, confirm it arrived, or report a problem." },
      { target: { text: "Order more stock" }, title: "Restock", body: "Browse supplier products and order again. Your payment stays protected until delivery." },
      HELP,
    ],
  },
  {
    id: "more",
    paths: ["/more"],
    name: "More",
    version: 1,
    steps: [
      { title: "Everything in one list", body: "Every part of BiManage that isn't in the bottom bar, grouped like the menu." },
      { target: { selector: '[data-app-main] section[aria-labelledby^="more-"]' }, title: "Grouped by area", body: "Start, Source, Sell, Manage, Understand and Grow. A lock means your plan doesn't include it yet." },
      HELP,
    ],
  },
  {
    id: "getting-started",
    paths: ["/onboarding/checklist"],
    name: "Getting started",
    version: 1,
    steps: [
      { title: "Your setup checklist", body: "Small steps to a ready-to-run business. Do them in any order, when you're ready." },
      { target: { heading: "Setup progress" }, title: "Your progress", body: "See how many steps are done. Ticked steps are complete." },
      { target: { selector: "[data-checklist-area]" }, title: "Grouped by area", body: "Steps follow the same areas as the menu. Open a step to go straight to it." },
      HELP,
    ],
  },
  {
    id: "reports",
    paths: ["/reports"],
    name: "Reports",
    version: 1,
    steps: [
      { title: "Analytics and reports", body: "Revenue, stock and collections together, for any period you choose." },
      { target: { label: "Revenue" }, title: "Key numbers", body: "Revenue, orders, average order and low stock for the selected period." },
      { target: { heading: "Revenue trend" }, title: "Revenue trend", body: "Money taken each day, from direct sales and your online store." },
      { target: { heading: "Best sellers" }, title: "Best sellers", body: "Your top products by units sold, across both channels." },
      { target: { heading: "What to watch next" }, title: "What to watch", body: "Pointers on what to look at next." },
      HELP,
    ],
  },
  {
    id: "selling-channels",
    paths: ["/settings/channels"],
    name: "Selling channels",
    version: 1,
    steps: [
      { title: "Your selling channels", body: "Sell retail, wholesale or both from one account and one shared stock balance." },
      { target: { label: "Business channels" }, title: "Where things stand", body: "See at a glance which channels are on. Your records are always kept." },
      { target: { heading: "Your selling channels" }, title: "Switch channels yourself", body: "Activate a channel, turn one off, or bring one back with its saved prices." },
      { target: { heading: "Channel management" }, title: "Nothing is lost", body: "Turning a channel off never deletes products, customers or history." },
      HELP,
    ],
  },
  {
    id: "launch-hub",
    paths: ["/start-a-business"],
    name: "Start a Business",
    version: 1,
    steps: [
      { title: "Start a Business", body: "Get practical help from the BiManage team to register, set up and grow your business." },
      { target: { heading: "What can we help you with?" }, title: "Pick a service", body: "Business set-up help, CAC registration or a custom domain. Each one starts with a short request." },
      { target: { heading: "A clear process" }, title: "No surprises", body: "The team reviews your request first. Any fee comes in a quote you approve before work starts." },
      { target: { heading: "Your service requests" }, title: "Follow your requests", body: "Every request you send shows here with its latest status." },
      HELP,
    ],
  },
  {
    id: "service-request",
    paths: ["/services/requests/:id"],
    name: "Request tracking",
    version: 1,
    steps: [
      { target: { selector: '[data-app-main] section[aria-label="Request status"]' }, title: "Where your request is", body: "The current status and what happens next. You'll also get a notification and an email when it changes." },
      { target: { selector: '[data-app-main] section[aria-label="Quote"]' }, title: "Your quote", body: "When the BiManage team sends a quote, review it here, then pay securely with Paystack or decline it." },
      { target: { selector: '[data-app-main] form[aria-label="Reply to the BiManage team"]' }, title: "Reply and send files", body: "Answer questions or send documents. The BiManage team replies here." },
      { target: { heading: "Your request timeline" }, title: "Every update", body: "Each step of your request, newest first." },
      HELP,
    ],
  },
  {
    id: "settings",
    paths: ["/settings"],
    name: "Settings",
    version: 1,
    steps: [
      { title: "Settings", body: "Your account, your business and how BiManage works for you." },
      { target: { text: "Your name, photo" }, title: "Your profile", body: "Your name, photo and contact details." },
      { target: { text: "The details on your invoices" }, title: "Business profile", body: "Your business name, logo and details used on invoices and your store." },
      { target: { text: "Start page, larger text" }, title: "Preferences", body: "Your start page, reduce motion and larger text." },
      { target: { text: "Change your password and keep" }, title: "Stay secure", body: "Change your password and turn on two-step sign-in." },
      HELP,
    ],
  },
];

/** Does this path belong to the tour? A ":param" segment matches any one segment. */
export const tourMatches = (tour: Tour, pathname: string) => {
  const p = pathname.replace(/\/+$/, "") || "/";
  return tour.paths.some((pattern) => {
    if (!pattern.includes(":")) return pattern === p;
    const a = pattern.split("/");
    const b = p.split("/");
    return a.length === b.length && a.every((seg, i) => (seg.startsWith(":") ? Boolean(b[i]) : seg === b[i]));
  });
};

/** The tour for a path, if it has one. */
export const tourFor = (pathname: string) => TOURS.find((t) => tourMatches(t, pathname));

export type TourState = Record<string, { status: "completed" | "skipped"; version: number; at?: string | null }>;

/** Should this tour start by itself? Not after it was finished or skipped (same version). */
export const shouldAutoStart = (tour: Tour, seen: TourState | undefined) => {
  if (!seen) return false; // progress not loaded (or failed): never pop up unasked
  const s = seen[tour.id];
  return !s || s.version < tour.version;
};

// ---------------------------------------------------------------------------
// Finding targets

const visible = (el: Element) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden";
const textOf = (el: Element) => (el.textContent ?? "").replace(/\s+/g, " ").trim();

export function resolveTarget(t: TourTarget, doc: Document = document): HTMLElement | null {
  const root: ParentNode = doc.querySelector("[data-app-main]") ?? doc;
  const pick = (els: Iterable<Element>) => {
    for (const el of els) if (visible(el)) return el as HTMLElement;
    return null;
  };
  if (t.selector) return pick(doc.querySelectorAll(t.selector));
  if (t.heading) {
    const want = t.heading.toLowerCase();
    const h = pick([...root.querySelectorAll("h1, h2, h3")].filter((e) => textOf(e).toLowerCase().startsWith(want)));
    return h ? ((h.closest("section") as HTMLElement | null) ?? h) : null;
  }
  if (t.label) {
    const want = t.label.toLowerCase();
    const el = pick([...root.querySelectorAll("p, span, dt, h3, div")].filter((e) => e.children.length === 0 && textOf(e).toLowerCase() === want));
    return el ? ((el.closest("section, article, li, a") as HTMLElement | null) ?? el.parentElement ?? el) : null;
  }
  if (t.text) {
    const want = t.text.toLowerCase();
    return pick([...root.querySelectorAll("a, button")].filter((e) => textOf(e).toLowerCase().includes(want)));
  }
  return null;
}

// ---------------------------------------------------------------------------
// Placing the pop-up

export type Placement =
  | { mode: "center" }
  | { mode: "sheet"; edge: "top" | "bottom" }
  | { mode: "float"; side: "top" | "bottom"; top: number; left: number; arrowX: number };

export const PHONE_MAX = 767;

/**
 * Where the pop-up goes. Phones get a sheet docked to the bottom (or the top
 * when the target is low on the screen); wider screens float it under the
 * target, or above when there's no room, kept 16px inside the screen.
 */
export function place(rect: { top: number; left: number; width: number; height: number } | null, pop: { width: number; height: number }, vw: number, vh: number, gap = 12, margin = 16): Placement {
  if (!rect) return { mode: "center" };
  if (vw <= PHONE_MAX) return { mode: "sheet", edge: rect.top + rect.height / 2 > vh * 0.55 ? "top" : "bottom" };
  const below = rect.top + rect.height + gap;
  const above = rect.top - gap - pop.height;
  const side = below + pop.height <= vh - margin || above < margin ? "bottom" : "top";
  const top = side === "bottom" ? Math.min(below, Math.max(margin, vh - margin - pop.height)) : above;
  const left = Math.min(Math.max(rect.left + rect.width / 2 - pop.width / 2, margin), Math.max(margin, vw - margin - pop.width));
  const arrowX = Math.min(Math.max(rect.left + rect.width / 2 - left, 20), pop.width - 20);
  return { mode: "float", side, top, left, arrowX };
}
