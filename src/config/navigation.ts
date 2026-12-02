import {
  IconLayoutDashboard,
  IconPackage,
  IconChartBar,
  IconReceipt,
  IconLayoutKanban,
  IconUsersGroup,
  IconBuildingStore,
  IconTruckDelivery,
  IconWallet,
  IconSparkles,
  IconTelescope,
  IconLifebuoy,
  IconCreditCard,
  IconSettings,
  IconHome,
  IconListCheck,
  IconDots,
  IconReportAnalytics,
  IconSpeakerphone,
  IconUsers,
  IconFileInvoice,
  IconMail,
  IconBell,
  IconHelpCircle,
  IconRocket,
  IconWorld,
  IconShieldCheck,
  IconHistory,
  IconUserCheck,
  IconWorldUpload,
  type Icon,
} from "@tabler/icons-react";
import type { Feature } from "./plans";
import { CUSTOMERS_FEATURE, CUSTOMER_PERMISSIONS } from "./customers";

export type Permission =
  | "viewDashboard"
  | "manageInventory"
  | "createOrders"
  | "deleteOrders"
  | "manageProjects"
  | "viewAnalytics"
  | "manageTeam"
  | "manageInvoices"
  | "accessBiSupplyNet"
  | "sellOnBiSupplyNet"
  | "manageSettings"
  | "manageMessages"
  | "viewCustomers"
  | "manageCustomers";

export interface NavItem {
  label: string;
  to: string;
  icon: Icon;
  /** Hidden from team members who lack this permission (with a list: lack all of them). */
  permission?: Permission | Permission[];
  /** Shown with a lock when the plan doesn't include it (the page explains the upgrade). */
  feature?: Feature;
  /** Owner only (billing). */
  ownerOnly?: boolean;
  /** One line under the label in the More menu. */
  description?: string;
  /** Left out of the desktop sidebar (still in the More menu). */
  moreOnly?: boolean;
}

export type NavAreaKey = "start" | "source" | "sell" | "manage" | "understand" | "grow";

export interface NavArea {
  key: NavAreaKey;
  label: string;
  /** Read out with the heading ("Sell: orders, store, customers"). */
  hint: string;
  items: NavItem[];
}

// The six areas of BiManage (CEO review, 28 Nov): Start, Source, Sell,
// Manage, Understand, Grow. The desktop sidebar shows them as collapsible
// groups; the phone More menu uses the same groups. Every destination appears
// once. The backend checklist (GET /onboarding/steps) uses the same keys.
export const NAV_AREAS: NavArea[] = [
  {
    key: "start",
    label: "Start",
    hint: "Your dashboard and getting started",
    items: [
      { label: "Dashboard", to: "/dashboard", icon: IconLayoutDashboard, permission: "viewDashboard", description: "Your business at a glance" },
      { label: "Getting started", to: "/onboarding/checklist", icon: IconListCheck, description: "Your setup checklist, step by step" },
      { label: "Start a Business", to: "/start-a-business", icon: IconRocket, description: "CAC registration, domains and set-up help" },
    ],
  },
  {
    key: "source",
    label: "Source",
    hint: "Buy stock from suppliers",
    items: [
      { label: "BiSupplyNet", to: "/bisupplynet", icon: IconTruckDelivery, feature: "bisupplynet", permission: ["accessBiSupplyNet", "sellOnBiSupplyNet"], description: "Buy from trusted suppliers and receive stock" },
      { label: "International sourcing", to: "/source/international", icon: IconWorld, permission: ["accessBiSupplyNet", "sellOnBiSupplyNet"], description: "Import from manufacturers: register your interest" },
    ],
  },
  {
    key: "sell",
    label: "Sell",
    hint: "Orders, your online store and customers",
    items: [
      { label: "Sales", to: "/sales", icon: IconChartBar, feature: "orders", permission: "viewAnalytics", description: "Sales overview" },
      { label: "Orders", to: "/orders", icon: IconReceipt, feature: "orders", description: "Record and track every sale" },
      { label: "Online Store", to: "/store", icon: IconBuildingStore, feature: "store", description: "Retail store, wholesale portal and online orders" },
      { label: "Wholesale buyers", to: "/store/wholesale/buyers", icon: IconUserCheck, feature: "store", description: "Approve and invite trade buyers" },
      { label: "Wholesale publishing", to: "/store/wholesale/publish", icon: IconWorldUpload, feature: "store", description: "Readiness checklist and publish your portal" },
      { label: "Customers", to: "/customers", icon: IconUsers, feature: CUSTOMERS_FEATURE, permission: CUSTOMER_PERMISSIONS.view, description: "Contacts, history and quick orders" },
      { label: "Invoices", to: "/invoices", icon: IconFileInvoice, feature: "invoices", permission: "manageInvoices", description: "Bill customers and track payment" },
    ],
  },
  {
    key: "manage",
    label: "Manage",
    hint: "Stock, work, team, money and settings",
    items: [
      { label: "Inventory", to: "/inventory", icon: IconPackage, feature: "inventory", description: "Products, stock and barcodes" },
      { label: "Projects", to: "/projects", icon: IconLayoutKanban, feature: "projects", description: "Boards, tasks and calendar" },
      { label: "Team", to: "/settings/team", icon: IconUsersGroup, permission: "manageTeam", description: "Invite people and set access" },
      { label: "Wallet", to: "/wallet", icon: IconWallet, ownerOnly: true, description: "Balance, payouts and transactions" },
      { label: "Messages", to: "/messages", icon: IconMail, description: "Customer and supplier chats" },
      { label: "Notifications", to: "/notifications", icon: IconBell, moreOnly: true, description: "Alerts and updates" },
      { label: "Support", to: "/support", icon: IconLifebuoy, description: "Tickets and service requests" },
      { label: "Settings", to: "/settings", icon: IconSettings, description: "Business, profile and security" },
    ],
  },
  {
    key: "understand",
    label: "Understand",
    hint: "Reports and answers from your data",
    items: [
      { label: "Reports", to: "/reports", icon: IconReportAnalytics, feature: "analytics", permission: "viewAnalytics", description: "Sales, stock and invoice reports" },
      { label: "FELI AI", to: "/feli", icon: IconSparkles, description: "Answers from your business data" },
      { label: "What FELI can see", to: "/feli/data-access", icon: IconShieldCheck, description: "Choose the data FELI may use" },
      { label: "FELI history", to: "/feli/history", icon: IconHistory, description: "What FELI used and did" },
    ],
  },
  {
    key: "grow",
    label: "Grow",
    hint: "Plans, social media, your domain and help",
    items: [
      { label: "Subscription", to: "/subscription", icon: IconCreditCard, ownerOnly: true, description: "Plan, credits and billing" },
      { label: "Social media", to: "/social", icon: IconSpeakerphone, description: "Join the waitlist for social media automation" },
      { label: "Store domain", to: "/store/domain", icon: IconWorld, feature: "store", description: "Your store's web address" },
      { label: "Help centre", to: "/support/help", icon: IconHelpCircle, description: "Guides and answers" },
      { label: "Future features", to: "/future-features", icon: IconTelescope, moreOnly: true, description: "What's coming next to BiManage" },
    ],
  },
];

/** Every sidebar destination, in area order. */
export const SIDEBAR_NAV: NavItem[] = NAV_AREAS.flatMap((a) => a.items.filter((i) => !i.moreOnly));

/**
 * The one destination a path belongs to: the most specific match wins, so
 * /store/wholesale/buyers is "Wholesale buyers", not also "Online Store".
 * Only this item is highlighted; parents keep their normal look (a parent
 * styled as active on the navy sidebar used to vanish).
 */
export function activeNav(pathname: string): { area: NavAreaKey; to: string } | undefined {
  let best: { area: NavAreaKey; to: string } | undefined;
  for (const a of NAV_AREAS)
    for (const i of a.items)
      if ((pathname === i.to || pathname.startsWith(`${i.to}/`)) && (!best || i.to.length > best.to.length)) best = { area: a.key, to: i.to };
  return best;
}

/** The area a path belongs to (the most specific destination wins). */
export function areaFor(pathname: string): NavAreaKey | undefined {
  return activeNav(pathname)?.area;
}

// Mobile tab bar (Figma "BiManage mobile bottom navigation", 26 Nov):
// Home, Products, Orders, Store, More.
export const MOBILE_TABS: NavItem[] = [
  { label: "Home", to: "/dashboard", icon: IconHome },
  { label: "Products", to: "/inventory", icon: IconPackage },
  { label: "Orders", to: "/orders", icon: IconReceipt },
  { label: "Store", to: "/store", icon: IconBuildingStore },
  { label: "More", to: "/more", icon: IconDots },
];

export interface MoreGroup {
  key: NavAreaKey;
  title: string;
  items: Array<NavItem & { description: string }>;
}

// Mobile "More" tab: every section, grouped by the six areas (Home is in the
// tab bar). Same icons, plan and permission rules as the sidebar.
export const MORE_MENU: MoreGroup[] = NAV_AREAS.map((a) => ({
  key: a.key,
  title: a.label,
  items: a.items.filter((i) => i.to !== "/dashboard").map((i) => ({ ...i, description: i.description ?? "" })),
})).filter((g) => g.items.length > 0);
