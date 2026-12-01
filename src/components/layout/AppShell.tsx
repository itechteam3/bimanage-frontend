import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { NavLink, Link, useLocation } from "react-router-dom";
import { IconBell, IconCamera, IconMail, IconLogout, IconMenu2, IconLock, IconChevronDown, IconRosetteDiscountCheckFilled, IconSearch, IconSettings, IconUserCircle, IconX } from "@tabler/icons-react";
import { cn } from "@/lib/cn";
import { Logo } from "@/components/brand/Logo";
import { Avatar as AvatarImage, IconButton } from "@/components/ui";
import { NAV_AREAS, MOBILE_TABS, activeNav, type NavAreaKey, type NavItem } from "@/config/navigation";
import { BackBar, HeaderBackButton } from "./BackNav";
import { HelpMenu } from "@/components/tour/HelpMenu";
import { CommandPalette, openCommandPalette, shortcutLabel } from "./CommandPalette";
import { WhatsNew } from "./WhatsNew";
import { MOTION, usePresence } from "@/lib/motion";

export interface ShellUser {
  name: string;
  businessName?: string;
  avatarUrl?: string | null;
  verified?: boolean;
}

export interface AppShellProps {
  /** Breadcrumb tail: "Workspace / Dashboard". */
  section: string;
  user?: ShellUser;
  /** Visibility per item (role permissions, owner-only, plan). */
  navState?: (item: NavItem) => "visible" | "locked" | "hidden";
  onLogout?: () => void;
  /** Opens the "change photo" dialog (avatar menu). */
  onChangePhoto?: () => void;
  unread?: { notifications: number; messages: number };
  children: ReactNode;
}

// One avatar size everywhere (header, menu, sidebar, mobile drawer): the
// Figma sidebar avatar token (36px).
const Avatar = ({ user, onBrand }: { user?: ShellUser; onBrand?: boolean }) => (
  <AvatarImage name={user?.name} src={user?.avatarUrl} className={onBrand ? "ring-2 ring-line-on-brand" : undefined} />
);

/**
 * The highlight behind the selected page. One element that slides (transform)
 * to whichever link is current, rather than each link painting its own.
 * Placed before paint; the slide only starts after the first placement.
 */
function useActiveIndicator(list: RefObject<HTMLUListElement | null>, marker: RefObject<HTMLSpanElement | null>, collapsed: unknown) {
  const { pathname } = useLocation();
  useLayoutEffect(() => {
    const ul = list.current;
    const el = marker.current;
    if (!ul || !el) return;
    const place = () => {
      // The most specific current link wins (e.g. /store/orders over /store).
      // Links in a folded group don't count.
      const links = Array.from(ul.querySelectorAll<HTMLAnchorElement>('a[aria-current="page"]')).filter((a) => !a.closest("[hidden]"));
      const active = links.sort((a, b) => (b.getAttribute("href")?.length ?? 0) - (a.getAttribute("href")?.length ?? 0))[0];
      if (!active) {
        el.removeAttribute("data-placed");
        return;
      }
      el.style.transform = `translateY(${active.offsetTop}px)`;
      el.style.height = `${active.offsetHeight}px`;
      el.setAttribute("data-placed", "");
    };
    place();
    // Enable the slide only once it has been placed (no slide-in from the top on load).
    const t = window.setTimeout(() => el.setAttribute("data-ready", ""), MOTION.fast);
    // Larger text, fonts loading or a resize can move the links.
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(place) : null;
    ro?.observe(ul);
    return () => {
      window.clearTimeout(t);
      ro?.disconnect();
    };
  }, [pathname, list, marker, collapsed]);
}

const COLLAPSED_KEY = "bimanage.nav.collapsed";
/** Folded until someone opens them (keeps the sidebar short on smaller screens). */
const FOLDED_BY_DEFAULT: NavAreaKey[] = ["grow"];
function readCollapsed(): NavAreaKey[] {
  try {
    const saved = localStorage.getItem(COLLAPSED_KEY);
    if (saved === null) return [...FOLDED_BY_DEFAULT];
    const v = JSON.parse(saved);
    return Array.isArray(v) ? v.filter((k): k is NavAreaKey => NAV_AREAS.some((a) => a.key === k)) : [];
  } catch {
    return [...FOLDED_BY_DEFAULT];
  }
}

/** Which area groups are folded away (remembered on this device). */
function useCollapsedAreas() {
  const [collapsed, setCollapsed] = useState<NavAreaKey[]>(readCollapsed);
  const toggle = (key: NavAreaKey) =>
    setCollapsed((prev) => {
      const next = prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key];
      try {
        localStorage.setItem(COLLAPSED_KEY, JSON.stringify(next));
      } catch {
        /* private mode: just not remembered */
      }
      return next;
    });
  return { collapsed, toggle };
}

function NavLinkRow({ item, state, active, onNavigate }: { item: NavItem; state: "visible" | "locked"; active: boolean; onNavigate?: () => void }) {
  const Icon = item.icon;
  return (
    <li>
      <Link
        to={item.to}
        aria-current={active ? "page" : undefined}
        onClick={onNavigate}
        className={
          cn(
            // The active background is the sliding indicator above.
            "motion-icon-host relative flex h-control-sm items-center gap-2 rounded-md px-2 py-1 text-nav transition-colors",
            active ? "rounded-lg text-ink-brand" : "text-ink-on-brand hover:bg-line-on-brand"
          )
        }
      >
        <span className="motion-icon flex size-nav-icon-slot items-center justify-center">
          <Icon aria-hidden="true" className="size-icon" stroke={1.75} />
        </span>
        <span className="flex-1 truncate">{item.label}</span>
        {state === "locked" && <IconLock aria-label="Upgrade to unlock" className="size-4 opacity-70" />}
      </Link>
    </li>
  );
}

// The sidebar, grouped by the six areas. Each heading folds its group away
// (remembered); opening a page inside a folded group unfolds it.
function NavList({ navState, onNavigate, idPrefix }: { navState?: AppShellProps["navState"]; onNavigate?: () => void; idPrefix: string }) {
  const list = useRef<HTMLUListElement>(null);
  const marker = useRef<HTMLSpanElement>(null);
  const { pathname } = useLocation();
  const activeItem = activeNav(pathname);
  const current = activeItem?.area;
  const { collapsed, toggle } = useCollapsedAreas();
  // Opening a page in a folded group unfolds it.
  useEffect(() => {
    if (current && collapsed.includes(current)) toggle(current);
  }, [current]);
  useActiveIndicator(list, marker, collapsed);
  return (
    <ul ref={list} className="relative flex flex-col gap-3">
      <span ref={marker} aria-hidden="true" data-nav-indicator="" className="motion-nav-indicator pointer-events-none absolute inset-x-0 top-0 rounded-lg bg-surface-nav-active" />
      {NAV_AREAS.map((area) => {
        const items = area.items
          .filter((i) => !i.moreOnly)
          .map((item) => ({ item, state: navState?.(item) ?? "visible" }))
          .filter((x): x is { item: NavItem; state: "visible" | "locked" } => x.state !== "hidden");
        if (!items.length) return null;
        const open = !collapsed.includes(area.key);
        const groupId = `${idPrefix}-area-${area.key}`;
        return (
          <li key={area.key} data-nav-area={area.key}>
            <button
              type="button"
              aria-expanded={open}
              aria-controls={groupId}
              title={area.hint}
              onClick={() => toggle(area.key)}
              className="flex h-7 w-full items-center gap-1 rounded-md px-2 text-left text-caption font-semibold uppercase tracking-wide text-ink-on-brand-soft hover:text-ink-on-brand"
            >
              <span className="flex-1">
                {area.label}
                <span className="sr-only">: {area.hint}</span>
              </span>
              <IconChevronDown aria-hidden="true" className={cn("size-4 transition-transform", !open && "-rotate-90")} />
            </button>
            <ul id={groupId} aria-label={area.label} hidden={!open} className="mt-1 flex flex-col gap-1">
              {items.map(({ item, state }) => (
                <NavLinkRow key={item.to} item={item} state={state} active={item.to === activeItem?.to} onNavigate={onNavigate} />
              ))}
            </ul>
          </li>
        );
      })}
    </ul>
  );
}

function SidebarFooter({ user, onLogout }: Pick<AppShellProps, "user" | "onLogout">) {
  return (
    <div className="mt-3 border-t border-line-on-brand px-2 pt-6">
      <div className="flex items-center gap-2">
        <Avatar user={user} onBrand />
        <div className="min-w-0 flex-1">
          <p className="truncate text-body-sm font-medium text-ink-on-brand">{user?.name}</p>
          {user?.businessName && <p className="truncate text-caption font-medium text-ink-on-brand-soft">{user.businessName}</p>}
        </div>
        {user?.verified && <IconRosetteDiscountCheckFilled aria-label="Verified account" className="size-4 shrink-0 text-success" />}
      </div>
      <button
        type="button"
        onClick={onLogout}
        className="mt-10 flex h-control-sm w-full items-center gap-2.5 rounded-md text-body font-medium text-ink-on-brand hover:bg-line-on-brand"
      >
        <IconLogout aria-hidden="true" className="size-icon-sm text-danger-on-brand" />
        Log Out
      </button>
    </div>
  );
}

// Desktop sidebar (Figma 1748:1513 / 1889:1781): 218px navy, flush left, full height.
function Sidebar({ user, navState, onLogout }: Pick<AppShellProps, "user" | "navState" | "onLogout">) {
  return (
    <aside className="sticky top-0 hidden h-dvh w-sidebar shrink-0 flex-col rounded-2xl bg-brand-navy px-3 pb-6 pt-7 text-ink-on-brand shadow-sidebar lg:flex">
      <Link to="/dashboard" className="px-2">
        <Logo tone="on-brand" size="rail" />
      </Link>
      {/* Figma: logo 178 wide (box 178×71). The first nav row stays at y=118 (Figma 138) so
          the 15 rows still fit a 900px-tall laptop screen without scrolling the nav more. */}
      <nav aria-label="Main" className="mt-9.5 flex-1 overflow-y-auto">
        <NavList navState={navState} idPrefix="sidebar" />
      </nav>
      <SidebarFooter user={user} onLogout={onLogout} />
    </aside>
  );
}

const Badge = ({ show }: { show: boolean }) =>
  show ? <span aria-hidden="true" className="absolute right-2 top-2 size-2 rounded-full bg-danger-on-brand ring-2 ring-surface-card" /> : null;

function UserMenu({ user, onLogout, onChangePhoto }: Pick<AppShellProps, "user" | "onLogout" | "onChangePhoto">) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="flex items-center gap-3 rounded-lg p-1 pr-2 hover:bg-surface-pale">
        <Avatar user={user} />
        <span className="sr-only max-w-48 truncate text-card-heading font-medium text-ink-strong min-[1280px]:not-sr-only">{user?.name}</span>
        <IconChevronDown aria-hidden="true" className={cn("size-icon text-ink-strong transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div role="menu" className="motion-menu absolute right-0 top-full z-30 mt-2 w-60 rounded-xl border border-line-subtle bg-surface-card p-2 shadow-floating">
          <div className="flex items-center gap-3 border-b border-line-subtle px-3 pb-3 pt-1">
            <Avatar user={user} />
            <span className="min-w-0 truncate text-body-sm font-medium text-ink-strong">{user?.name}</span>
          </div>
          {onChangePhoto && (
            <button
              role="menuitem"
              type="button"
              onClick={() => {
                setOpen(false);
                onChangePhoto();
              }}
              className="mt-1 flex w-full items-center gap-2 rounded-md px-3 py-2.5 text-body-lg text-ink-strong hover:bg-surface-pale"
            >
              <IconCamera aria-hidden="true" className="size-icon text-ink-muted" /> Change photo
            </button>
          )}
          <Link role="menuitem" to="/settings/profile" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-md px-3 py-2.5 text-body-lg text-ink-strong hover:bg-surface-pale">
            <IconUserCircle aria-hidden="true" className="size-icon text-ink-muted" /> Profile
          </Link>
          <Link role="menuitem" to="/settings" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-md px-3 py-2.5 text-body-lg text-ink-strong hover:bg-surface-pale">
            <IconSettings aria-hidden="true" className="size-icon text-ink-muted" /> Settings
          </Link>
          <button role="menuitem" type="button" onClick={onLogout} className="flex w-full items-center gap-2 rounded-md px-3 py-2.5 text-body-lg text-danger hover:bg-danger-bg">
            <IconLogout aria-hidden="true" className="size-icon" /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}

// Desktop header (Figma 1749:1558, as on 03.02): 72px white strip.
function DesktopHeader({ section, user, unread, onLogout, onChangePhoto }: Pick<AppShellProps, "section" | "user" | "unread" | "onLogout" | "onChangePhoto">) {
  const n = unread?.notifications ?? 0;
  const m = unread?.messages ?? 0;
  return (
    <header className="hidden h-header items-center justify-between gap-4 bg-surface-card px-6 lg:flex min-[1280px]:px-12">
      <p className="min-w-0 truncate text-body-sm text-ink-secondary">
        Workspace<span aria-hidden="true">&nbsp;&nbsp;/&nbsp;&nbsp;</span>
        <span className="sr-only"> / </span>
        <span>{section}</span>
      </p>
      <div className="flex shrink-0 items-center gap-3">
        <button
          type="button"
          onClick={openCommandPalette}
          aria-label={`Search BiManage (${shortcutLabel()})`}
          aria-keyshortcuts="Control+K Meta+K"
          data-tour="search"
          className="flex h-header-action min-w-header-action items-center justify-center gap-2 rounded-full bg-surface-pale px-3 text-body-sm text-ink-muted hover:bg-surface-tonal min-[1280px]:justify-start min-[1280px]:pl-4 min-[1280px]:pr-2"
        >
          <IconSearch aria-hidden="true" className="size-icon-sm" />
          <span className="hidden pr-6 min-[1280px]:inline">Search</span>
          <kbd aria-hidden="true" className="hidden rounded-md border border-line-subtle bg-surface-card px-1.5 py-0.5 font-sans text-caption text-ink-muted min-[1280px]:inline">
            {shortcutLabel()}
          </kbd>
        </button>
        <WhatsNew />
        <HelpMenu />
        <Link to="/notifications" className="relative flex size-header-action items-center justify-center rounded-full bg-surface-pale text-ink-strong hover:bg-surface-tonal" aria-label={n ? `Notifications, ${n} unread` : "Notifications"}>
          <IconBell aria-hidden="true" className="size-icon" />
          <Badge show={n > 0} />
        </Link>
        <Link to="/messages" className="relative flex size-header-action items-center justify-center rounded-full bg-surface-pale text-ink-strong hover:bg-surface-tonal" aria-label={m ? `Messages, ${m} unread` : "Messages"}>
          <IconMail aria-hidden="true" className="size-icon" />
          <Badge show={m > 0} />
        </Link>
        <span className="w-0 min-[1280px]:w-2" />
        <UserMenu user={user} onLogout={onLogout} onChangePhoto={onChangePhoto} />
      </div>
    </header>
  );
}

// Mobile header (Figma 1924:1387) and slide-in navigation.
function MobileHeader({ user, navState, onLogout }: Pick<AppShellProps, "user" | "navState" | "onLogout">) {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  useEffect(() => setOpen(false), [location.pathname]);
  // Slides in from the left and back out (the backdrop fades) before unmounting.
  const drawer = usePresence(open, MOTION.base);
  return (
    <>
      <header className="sticky top-0 z-20 flex h-mobile-header items-center justify-between bg-brand-navy px-5 lg:hidden">
        <div className="flex items-center gap-2">
          <HeaderBackButton />
          <Link to="/dashboard">
            <Logo tone="on-brand" compact />
          </Link>
        </div>
        <div className="flex items-center gap-0.5">
          <IconButton tone="on-brand" size="sm" label="Search BiManage" data-tour="search" aria-keyshortcuts="Control+K Meta+K" icon={<IconSearch aria-hidden="true" className="size-6" />} onClick={openCommandPalette} />
          <WhatsNew onBrand />
          <HelpMenu onBrand />
          <IconButton tone="on-brand" size="sm" label="Open menu" aria-expanded={open} icon={<IconMenu2 aria-hidden="true" className="size-6" />} onClick={() => setOpen(true)} />
        </div>
      </header>
      {drawer.mounted && (
        <div data-state={drawer.state} {...(open ? {} : ({ inert: "" } as Record<string, string>))} className="motion-drawer fixed inset-0 z-40 lg:hidden">
          <button type="button" aria-label="Close menu" className="motion-drawer-backdrop absolute inset-0 bg-surface-overlay" onClick={() => setOpen(false)} />
          <aside className="motion-drawer-panel absolute inset-y-0 left-0 flex w-sidebar flex-col overflow-y-auto rounded-r-2xl bg-brand-navy px-3 pb-6 pt-5 text-ink-on-brand shadow-floating">
            <div className="flex items-center justify-between px-2">
              <Logo tone="on-brand" />
              <IconButton tone="on-brand" size="sm" label="Close menu" icon={<IconX aria-hidden="true" className="size-6" />} onClick={() => setOpen(false)} />
            </div>
            <nav aria-label="Main" className="mt-8 flex-1">
              <NavList navState={navState} idPrefix="drawer" onNavigate={() => setOpen(false)} />
            </nav>
            <SidebarFooter user={user} onLogout={onLogout} />
          </aside>
        </div>
      )}
    </>
  );
}

// Mobile tab bar (Figma 1924:1387): 408x68, r=22, tabs 94x52 r=15.
function MobileTabs() {
  return (
    <nav
      aria-label="Quick links"
      className="fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-20 mx-auto flex h-mobile-tab-bar max-w-mobile-tab-bar-w items-center gap-1 rounded-tab-bar border border-line-subtle bg-surface-card px-2 shadow-raised lg:hidden"
    >
      {MOBILE_TABS.map(({ label, to, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          className={({ isActive }) =>
            cn("flex h-mobile-tab flex-1 flex-col items-center justify-center gap-0.5 rounded-tab text-body-sm font-semibold", isActive ? "bg-surface-tonal text-ink-brand" : "text-ink-muted")
          }
        >
          <Icon aria-hidden="true" className="size-icon" stroke={1.75} />
          {label}
        </NavLink>
      ))}
    </nav>
  );
}

export function AppShell({ section, user, navState, onLogout, onChangePhoto, unread, children }: AppShellProps) {
  return (
    <div className="min-h-dvh bg-surface-page lg:flex">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-surface-card focus:px-4 focus:py-2">
        Skip to content
      </a>
      <Sidebar user={user} navState={navState} onLogout={onLogout} />
      <MobileHeader user={user} navState={navState} onLogout={onLogout} />
      <div className="flex min-w-0 flex-1 flex-col">
        <DesktopHeader section={section} user={user} unread={unread} onLogout={onLogout} onChangePhoto={onChangePhoto} />
        {/* Bottom padding clears the tab bar and the floating "Report an issue" button. */}
        <main id="main" data-app-main className="relative flex-1 px-5 pb-44 pt-5 lg:px-12 lg:pb-24 lg:pt-6">
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-52 bg-gradient-atmosphere" />
          <div className="relative mx-auto w-full max-w-6xl">
            <BackBar />
            {children}
          </div>
        </main>
      </div>
      <MobileTabs />
      <CommandPalette />
    </div>
  );
}
