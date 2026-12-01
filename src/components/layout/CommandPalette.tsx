import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { IconArrowRight, IconClock, IconSearch, IconX } from "@tabler/icons-react";
import { cn } from "@/lib/cn";
import { NAV_AREAS, SIDEBAR_NAV, type NavItem } from "@/config/navigation";
import { useNavState } from "@/lib/nav/useNavState";
import { MIN_QUERY, safeInternalLink, useWorkspaceSearch } from "@/lib/search/api";
import { errorMessage } from "@/lib/api/errorMessage";
import { Spinner } from "@/components/ui";

// Ctrl+K (Cmd+K on a Mac) search: one box for products, customers, orders,
// invoices, projects, suppliers and help articles, plus quick links to every
// part of the app. Accessible dialog with the combobox + listbox pattern:
// arrows move, Enter opens, Esc closes.

const OPEN_EVENT = "bimanage:open-search";
/** Open the search from anywhere (the header buttons). */
export const openCommandPalette = () => window.dispatchEvent(new Event(OPEN_EVENT));

const RECENT_KEY = "bimanage.search.recent";
const MAX_RECENT = 4;

function readRecent(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, MAX_RECENT) : [];
  } catch {
    return [];
  }
}
function rememberPage(to: string) {
  try {
    const next = [to, ...readRecent().filter((x) => x !== to)].slice(0, MAX_RECENT);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    /* private mode: not remembered */
  }
}

/** The nav destination a path belongs to (most specific wins). */
function navItemFor(pathname: string): NavItem | undefined {
  return SIDEBAR_NAV.filter((i) => pathname === i.to || pathname.startsWith(`${i.to}/`)).sort((a, b) => b.to.length - a.to.length)[0];
}

interface Option {
  id: string;
  title: string;
  subtitle?: string | null;
  link: string;
  icon?: NavItem["icon"];
}
interface Section {
  key: string;
  label: string;
  options: Option[];
}

const isMac = () => typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
export const shortcutLabel = () => (isMac() ? "⌘K" : "Ctrl+K");

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [debounced, setDebounced] = useState("");
  const [active, setActive] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const navState = useNavState();
  const titleId = useId();
  const listId = useId();

  // Remember the app areas visited, for "Recent pages".
  useEffect(() => {
    const item = navItemFor(pathname);
    if (item) rememberPage(item.to);
  }, [pathname]);

  // Ctrl+K / Cmd+K anywhere, and the header buttons.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_EVENT, onOpen);
    };
  }, []);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open && !el.open) {
      el.showModal();
      input.current?.focus();
    }
    if (!open && el.open) el.close();
    if (!open) {
      setText("");
      setDebounced("");
    }
  }, [open]);

  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(text.trim()), 250);
    return () => window.clearTimeout(t);
  }, [text]);

  const searching = text.trim().length >= MIN_QUERY;
  const search = useWorkspaceSearch(searching ? debounced : "");
  const allowed = useMemo(() => SIDEBAR_NAV.filter((i) => navState(i) !== "hidden"), [navState]);

  const sections: Section[] = useMemo(() => {
    if (!searching) {
      const recent = readRecent()
        .filter((to) => to !== navItemFor(pathname)?.to)
        .map((to) => allowed.find((i) => i.to === to))
        .filter((i): i is NavItem => Boolean(i));
      const toOption = (prefix: string) => (i: NavItem) => ({ id: `${prefix}-${i.to}`, title: i.label, subtitle: i.description, link: i.to, icon: i.icon });
      const out: Section[] = [];
      if (recent.length) out.push({ key: "recent", label: "Recent pages", options: recent.map(toOption("recent")) });
      const q = text.trim().toLowerCase();
      for (const area of NAV_AREAS) {
        const items = area.items.filter((i) => allowed.includes(i) && (!q || i.label.toLowerCase().includes(q)));
        if (items.length) out.push({ key: area.key, label: area.label, options: items.map(toOption(area.key)) });
      }
      return out;
    }
    if (!search.data) return [];
    // Matching app pages first, then the server's results.
    const q = text.trim().toLowerCase();
    const pages = allowed.filter((i) => i.label.toLowerCase().includes(q));
    const out: Section[] = pages.length ? [{ key: "pages", label: "Pages", options: pages.map((i) => ({ id: `page-${i.to}`, title: i.label, subtitle: i.description, link: i.to, icon: i.icon })) }] : [];
    for (const g of search.data.groups ?? []) {
      const options = (g.items ?? [])
        .map((it) => ({ ...it, link: safeInternalLink(it.link) }))
        .filter((it): it is typeof it & { link: string } => Boolean(it.link && it.title))
        .map((it) => ({ id: `${g.type}-${it.id}`, title: it.title, subtitle: it.subtitle, link: it.link }));
      if (options.length) out.push({ key: g.type, label: g.label, options });
    }
    return out;
  }, [searching, search.data, text, allowed, pathname]);

  const flat = sections.flatMap((s) => s.options);
  useEffect(() => setActive(0), [debounced, searching]);
  const current = flat[Math.min(active, flat.length - 1)];
  const optionId = (o: Option) => `${listId}-${o.id.replace(/[^a-zA-Z0-9_-]/g, "_")}`;

  const go = (o: Option) => {
    const link = safeInternalLink(o.link);
    if (!link) return;
    setOpen(false);
    navigate(link);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!flat.length) return;
      const d = e.key === "ArrowDown" ? 1 : -1;
      setActive((i) => (Math.min(i, flat.length - 1) + d + flat.length) % flat.length);
    } else if (e.key === "Home" && flat.length) {
      setActive(0);
    } else if (e.key === "End" && flat.length) {
      setActive(flat.length - 1);
    } else if (e.key === "Enter" && current) {
      e.preventDefault();
      go(current);
    }
  };

  // Keep the highlighted option in view.
  const currentDomId = current ? optionId(current) : undefined;
  useEffect(() => {
    if (currentDomId) document.getElementById(currentDomId)?.scrollIntoView?.({ block: "nearest" });
  }, [currentDomId]);

  const waiting = searching && (debounced !== text.trim() || search.isFetching) && !search.error;
  const noResults = searching && !waiting && !search.error && search.data && flat.length === 0;

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          setOpen(false);
        }
      }}
      onClick={(e) => {
        if (e.target === dialog.current) setOpen(false);
      }}
      data-command-palette=""
      className="m-auto mt-[10vh] w-[calc(100%-2rem)] max-w-2xl overflow-hidden rounded-2xl border border-line-subtle bg-surface-card p-0 text-ink-strong shadow-floating backdrop:bg-surface-overlay"
    >
      {open && (
        <>
      <h2 id={titleId} className="sr-only">
        Search BiManage
      </h2>
      <div className="flex items-center gap-3 border-b border-line-subtle px-4">
        <IconSearch aria-hidden="true" className="size-icon shrink-0 text-ink-muted" />
        <input
          ref={input}
          type="text"
          role="combobox"
          aria-label="Search products, customers, orders and pages"
          aria-expanded={flat.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={currentDomId}
          autoComplete="off"
          spellCheck={false}
          placeholder="Search products, customers, orders and pages"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          className="h-14 min-w-0 flex-1 bg-transparent text-body-lg text-ink-strong outline-none placeholder:text-ink-muted"
        />
        {waiting && <Spinner className="size-5 text-ink-brand" />}
        <button type="button" onClick={() => setOpen(false)} aria-label="Close search" className="flex size-9 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-surface-pale">
          <IconX aria-hidden="true" className="size-5" />
        </button>
      </div>
      <div className="max-h-[60vh] overflow-y-auto p-2">
        <p className="sr-only" role="status" aria-live="polite">
          {searching && !waiting ? (search.error ? "Search failed" : `${flat.length} result${flat.length === 1 ? "" : "s"}`) : ""}
        </p>
        {search.error && searching ? (
          <p className="px-3 py-6 text-center text-body text-ink-muted">{errorMessage(search.error, "Search isn't working right now. Please try again in a moment.")}</p>
        ) : noResults ? (
          <p className="px-3 py-6 text-center text-body text-ink-muted">
            No results for “{text.trim()}”. Try a product name, an order number or a customer's phone.
          </p>
        ) : (
          <ul id={listId} role="listbox" aria-label="Results" className="flex flex-col gap-2">
            {sections.map((s) => (
              <li key={s.key} role="presentation">
                <div id={`${listId}-${s.key}`} className="flex items-center gap-1.5 px-3 pb-1 pt-2 text-caption font-semibold uppercase text-ink-muted">
                  {s.key === "recent" && <IconClock aria-hidden="true" className="size-3.5" />}
                  {s.label}
                </div>
                <ul role="group" aria-labelledby={`${listId}-${s.key}`}>
                  {s.options.map((o) => {
                    const selected = current?.id === o.id;
                    const Icon = o.icon;
                    return (
                      <li
                        key={o.id}
                        id={optionId(o)}
                        role="option"
                        aria-selected={selected}
                        onMouseMove={() => setActive(flat.indexOf(o))}
                        onClick={() => go(o)}
                        className={cn("flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5", selected ? "bg-surface-tonal" : "hover:bg-surface-pale")}
                      >
                        {Icon && (
                          <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-md bg-surface-tint-blue text-ink-brand">
                            <Icon className="size-4" stroke={1.75} />
                          </span>
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-body font-medium text-ink-strong">{o.title}</span>
                          {o.subtitle && <span className="block truncate text-body-sm text-ink-muted">{o.subtitle}</span>}
                        </span>
                        {selected && <IconArrowRight aria-hidden="true" className="size-4 shrink-0 text-ink-brand" />}
                      </li>
                    );
                  })}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="hidden border-t border-line-subtle px-4 py-2 text-caption text-ink-muted md:block">
        Use the arrow keys to move, Enter to open and Esc to close.
      </p>
        </>
      )}
    </dialog>
  );
}
