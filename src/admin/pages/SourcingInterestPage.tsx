import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { IconDownload } from "@tabler/icons-react";
import { Button } from "@/components/ui";
import { buildDownloadUrl, saveBlob, ApiError } from "@/lib/api/client";
import { AdminPage, Toolbar, SearchBox, FilterSelect, Records, Pager, ErrorBox, dateTime, useDebounced, type Column } from "../components/AdminKit";
import { ADMIN_FETCH, adminApi } from "../lib/api";
import { adminSession } from "../lib/session";

// International sourcing sign-ups (coming soon page): importers and
// manufacturers who registered interest, with a CSV export.
// GET /api/admin/sourcing-interest (support.manage).

type Side = "" | "importer" | "manufacturer";
interface Entry {
  _id: string;
  role: "importer" | "manufacturer";
  name: string;
  business: string;
  country: string;
  categories: string[];
  email: string;
  phone?: string;
  note?: string;
  source: "app" | "public";
  createdAt: string;
}
interface Page {
  entries: Entry[];
  total: number;
  page: number;
  totalPages: number;
  counts: { importer: number; manufacturer: number; all: number };
}

const SIDES: Array<[Side, string]> = [
  ["", "Everyone"],
  ["importer", "Importers"],
  ["manufacturer", "Manufacturers"],
];

export function SourcingInterestPage() {
  const [role, setRole] = useState<Side>("");
  const [text, setText] = useState("");
  const [page, setPage] = useState(1);
  const q = useDebounced(text.trim(), 300);
  const query: Record<string, string | number> = { page, limit: 25, ...(role ? { role } : {}), ...(q ? { q } : {}) };
  const list = useQuery({ queryKey: ["admin", "sourcing-interest", query], queryFn: () => adminApi<Page>("/admin/sourcing-interest", { query }), placeholderData: keepPreviousData });
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<unknown>(null);

  const exportCsv = async () => {
    setExporting(true);
    setExportError(null);
    try {
      const res = await fetch(buildDownloadUrl("/admin/sourcing-interest", { format: "csv", ...(role ? { role } : {}), ...(q ? { q } : {}) }), { ...ADMIN_FETCH });
      if (res.status === 401) adminSession.clear("ended");
      if (!res.ok) throw new ApiError("We couldn't export the list. Please try again.", res.status);
      saveBlob(await res.blob(), `international-sourcing-interest-${new Date().toISOString().slice(0, 10)}.csv`);
    } catch (err) {
      setExportError(err);
    } finally {
      setExporting(false);
    }
  };

  const columns: Column<Entry>[] = [
    { key: "date", label: "Signed up", cell: (r) => dateTime(r.createdAt) },
    { key: "side", label: "Side", cell: (r) => (r.role === "importer" ? "Importer" : "Manufacturer") },
    { key: "who", label: "Name and business", cell: (r) => <span className="block min-w-0 break-words"><span className="block font-semibold text-ink-strong">{r.name}</span>{r.business}</span> },
    { key: "country", label: "Country", cell: (r) => r.country },
    { key: "cats", label: "Categories", cell: (r) => <span className="break-words">{r.categories.join(", ")}</span> },
    { key: "contact", label: "Contact", cell: (r) => <span className="block min-w-0 [overflow-wrap:anywhere]">{r.email}{r.phone ? <span className="block text-ink-muted">{r.phone}</span> : null}</span> },
    { key: "from", label: "From", cell: (r) => (r.source === "app" ? "App" : "Public page") },
  ];

  const c = list.data?.counts;
  return (
    <AdminPage
      title="International sourcing"
      eyebrow="Growth"
      intro={c ? `${c.all} sign-ups: ${c.importer} importers and ${c.manufacturer} manufacturers. Everyone agreed to be contacted by the BiManage team.` : "People who registered interest on the coming-soon page."}
      actions={
        <Button variant="outlined" size="md" loading={exporting} loadingText="Exporting…" onClick={() => void exportCsv()} icon={<IconDownload aria-hidden="true" className="size-4" />}>
          Export CSV
        </Button>
      }
    >
      {exportError ? <ErrorBox error={exportError} /> : null}
      <Toolbar>
        <SearchBox value={text} onChange={(v) => (setText(v), setPage(1))} placeholder="Search name, business, email or country" label="Search sign-ups" />
        <FilterSelect label="Side" value={role} onChange={(v) => (setRole(v), setPage(1))} options={SIDES} />
      </Toolbar>
      <Records
        title="Sign-ups"
        columns={columns}
        rows={list.data?.entries}
        rowKey={(r) => r._id}
        empty={q || role ? "No sign-ups match. Try another search." : "No one has registered interest yet."}
        loading={list.isLoading}
        error={list.error}
        onRetry={() => void list.refetch()}
        footer={list.data ? <Pager page={list.data.page} totalPages={list.data.totalPages} onPage={setPage} /> : null}
      />
    </AdminPage>
  );
}
