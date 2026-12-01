import { useState } from "react";
import { Link } from "react-router-dom";
import { IconGift } from "@tabler/icons-react";
import { cn } from "@/lib/cn";
import { Button, Dialog } from "@/components/ui";
import { openCommandPalette } from "./CommandPalette";

// "What's new": recent features, newest first. A static list kept with the
// app (no server call). The trigger shows a dot until the newest item has
// been seen on this device. Only list features that are live.
export interface WhatsNewItem {
  id: string;
  title: string;
  body: string;
  /** An app page to try it (internal only). */
  link?: { to: string; label: string };
  /** Opens Ctrl+K search instead of a page. */
  search?: boolean;
}

export const WHATS_NEW: WhatsNewItem[] = [
  { id: "2026-12-search", title: "Search everything with Ctrl+K", body: "Find products, customers, orders, invoices, projects, suppliers and help articles from one box, or jump to any page. On a Mac, press Cmd+K.", search: true },
  { id: "2026-12-areas", title: "A simpler menu in six areas", body: "Start, Source, Sell, Manage, Understand and Grow. Fold away the areas you use less, and follow the getting started checklist.", link: { to: "/onboarding/checklist", label: "Open the checklist" } },
  { id: "2026-12-start-a-business", title: "Start a Business services", body: "Ask the BiManage team for help with CAC registration, a custom domain or setting up your business, then follow each request to the end.", link: { to: "/start-a-business", label: "See the services" } },
  { id: "2026-12-feli-sources", title: "FELI answers from your data, with sources", body: "Answers about your sales and stock show where they came from and the dates they cover. You choose what FELI can see.", link: { to: "/feli", label: "Ask FELI" } },
  { id: "2026-12-bisupplynet-tiers", title: "BiSupplyNet bulk prices and receiving stock", body: "Suppliers can set lower prices for bigger orders, and you can add a delivered order straight into your inventory.", link: { to: "/bisupplynet", label: "Open BiSupplyNet" } },
  { id: "2026-11-channels", title: "Selling channels and the wholesale portal", body: "Sell retail, wholesale or both from one catalogue and one stock record. Approved trade buyers order in bulk at your wholesale prices.", link: { to: "/store/channels", label: "Set up your channels" } },
  { id: "2026-11-support", title: "Ticket feedback, quiet hours and attachment history", body: "Rate how a ticket was resolved or reopen it, pause notifications overnight with quiet hours, and find every file shared in a ticket or chat.", link: { to: "/notifications/preferences", label: "Set quiet hours" } },
];

const SEEN_KEY = "bimanage.whatsnew.seen";
const latest = WHATS_NEW[0]!.id;
function readSeen(): string | null {
  try {
    return localStorage.getItem(SEEN_KEY);
  } catch {
    return null;
  }
}
function markSeen() {
  try {
    localStorage.setItem(SEEN_KEY, latest);
  } catch {
    /* private mode: the dot comes back next visit */
  }
}

export function WhatsNew({ onBrand = false }: { onBrand?: boolean }) {
  const [open, setOpen] = useState(false);
  const [unseen, setUnseen] = useState(() => readSeen() !== latest);
  const show = () => {
    setOpen(true);
    setUnseen(false);
    markSeen();
  };
  return (
    <>
      <button
        type="button"
        onClick={show}
        aria-haspopup="dialog"
        aria-label={unseen ? "What's new (new features)" : "What's new"}
        data-whats-new=""
        className={cn(
          "relative flex items-center justify-center rounded-full",
          onBrand ? "size-11 text-ink-on-brand hover:bg-line-on-brand" : "size-header-action bg-surface-pale text-ink-strong hover:bg-surface-tonal"
        )}
      >
        <IconGift aria-hidden="true" className={onBrand ? "size-6" : "size-icon"} />
        {unseen && <span aria-hidden="true" data-unseen-dot="" className="absolute right-2 top-2 size-2 rounded-full bg-danger-on-brand ring-2 ring-surface-card" />}
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="What's new in BiManage"
        icon={<IconGift className="size-7" />}
        actions={
          <Button variant="outlined" fullWidth onClick={() => setOpen(false)}>
            Close
          </Button>
        }
      >
        {open && (
        <ul className="flex max-h-[50vh] flex-col gap-4 overflow-y-auto pr-1">
          {WHATS_NEW.map((item) => (
            <li key={item.id} className="rounded-xl border border-line-subtle p-4">
              <h3 className="text-body-lg font-semibold text-ink-strong">{item.title}</h3>
              <p className="mt-1 text-body-sm text-ink-muted">{item.body}</p>
              {item.search ? (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    openCommandPalette();
                  }}
                  className="mt-2 text-body-sm font-semibold text-ink-brand hover:underline"
                >
                  Try search
                </button>
              ) : (
                item.link && (
                  <Link to={item.link.to} onClick={() => setOpen(false)} className="mt-2 inline-block text-body-sm font-semibold text-ink-brand hover:underline">
                    {item.link.label}
                  </Link>
                )
              )}
            </li>
          ))}
        </ul>
        )}
      </Dialog>
    </>
  );
}
