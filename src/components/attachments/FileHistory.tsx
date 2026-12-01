import { useState } from "react";
import { IconFile, IconFileSpreadsheet, IconFileText, IconPhoto, IconFileTypePdf, IconSearch } from "@tabler/icons-react";
import { Button, ListSkeleton } from "@/components/ui";
import { ErrorNote } from "@/components/feedback/ErrorNote";
import { cn } from "@/lib/cn";
import type { FileHistory as History, FileKind, SharedFile } from "@/lib/support/api";

// Attachment history (Figma "Secure file sharing": Details & actions →
// History → Attachment history). Every file shared on a ticket or in a
// conversation, newest first, with filters by kind and a name search.

export interface FileHistoryQuery {
  kind: FileKind | "";
  q: string;
  page: number;
}

const KINDS: Array<[FileKind | "", string]> = [
  ["", "All"],
  ["image", "Images"],
  ["pdf", "PDFs"],
  ["document", "Documents"],
  ["spreadsheet", "Spreadsheets"],
  ["other", "Other"],
];

const ICONS: Record<FileKind, typeof IconFile> = { image: IconPhoto, pdf: IconFileTypePdf, document: IconFileText, spreadsheet: IconFileSpreadsheet, other: IconFile };

const size = (n?: number) => (!n ? "" : n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / (1024 * 1024)).toFixed(1)} MB`);
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-NG", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "");

function FileRow({ f }: { f: SharedFile }) {
  const Icon = ICONS[f.kind] ?? IconFile;
  return (
    <li className="flex min-w-0 items-start gap-3 py-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-md bg-surface-pale text-ink-brand" aria-hidden="true">
        <Icon className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <a href={f.url} target="_blank" rel="noopener noreferrer" className="block truncate font-semibold text-ink-brand underline-offset-2 hover:underline">
          {f.name}
        </a>
        <span className="block text-body-sm text-ink-muted">
          {f.sharedBy.mine ? "You" : f.sharedBy.name}
          {f.sharedAt ? ` · ${when(f.sharedAt)}` : ""}
          {size(f.size) ? ` · ${size(f.size)}` : ""}
        </span>
      </span>
    </li>
  );
}

export function FileHistory({
  data,
  isLoading,
  error,
  onRetry,
  query,
  onQuery,
}: {
  data?: History;
  isLoading: boolean;
  error?: unknown;
  onRetry?: () => void;
  query: FileHistoryQuery;
  onQuery: (q: FileHistoryQuery) => void;
}) {
  const [text, setText] = useState(query.q);
  const counts = data?.counts;
  return (
    <div className="flex flex-col gap-4">
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          onQuery({ ...query, q: text.trim(), page: 1 });
        }}
        className="flex min-w-0 items-center gap-2 rounded-md border border-line-default bg-surface-card px-3"
      >
        <IconSearch aria-hidden="true" className="size-4 shrink-0 text-ink-muted" />
        <label className="sr-only" htmlFor="file-history-search">
          Search files by name
        </label>
        <input id="file-history-search" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Search files by name" className="min-h-11 min-w-0 flex-1 bg-transparent text-body-sm outline-none" />
      </form>
      <div className="flex flex-wrap gap-2" role="group" aria-label="File type">
        {KINDS.map(([k, label]) => {
          const n = counts ? counts[k || "all"] : undefined;
          if (k && counts && !n) return null;
          const on = query.kind === k;
          return (
            <button
              key={k || "all"}
              type="button"
              aria-pressed={on}
              onClick={() => onQuery({ ...query, kind: k, page: 1 })}
              className={cn("min-h-11 rounded-full px-4 text-body-sm font-semibold", on ? "bg-surface-tint-blue text-ink-brand" : "bg-surface-pale text-ink-muted hover:text-ink-brand")}
            >
              {label}
              {n !== undefined ? ` (${n})` : ""}
            </button>
          );
        })}
      </div>
      {isLoading && !data ? (
        <ListSkeleton label="Loading files…" />
      ) : error ? (
        <ErrorNote error={error} fallback="We couldn't load the files. Please try again." onRetry={onRetry} />
      ) : !data?.files.length ? (
        <p className="rounded-md bg-surface-pale px-4 py-4 text-body-sm text-ink-muted">{query.q || query.kind ? "No files match. Try another search or file type." : "No files shared yet. Files you or the other side attach will appear here."}</p>
      ) : (
        <>
          <ul className="divide-y divide-line-subtle" aria-label="Shared files">
            {data.files.map((f, i) => (
              <FileRow key={`${f.url}-${i}`} f={f} />
            ))}
          </ul>
          {data.totalPages > 1 && (
            <div className="flex items-center justify-between gap-2">
              <Button size="md" variant="outlined" disabled={data.page <= 1} onClick={() => onQuery({ ...query, page: data.page - 1 })}>
                Previous
              </Button>
              <span className="text-body-sm text-ink-muted">
                Page {data.page} of {data.totalPages}
              </span>
              <Button size="md" variant="outlined" disabled={data.page >= data.totalPages} onClick={() => onQuery({ ...query, page: data.page + 1 })}>
                Next
              </Button>
            </div>
          )}
        </>
      )}
      {data?.retention && <p className="text-caption text-ink-muted">{data.retention}</p>}
    </div>
  );
}
