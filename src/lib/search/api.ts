import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api/client";

// Ctrl+K workspace search (backend #134): GET /api/search?q=
// → { query, groups: [{ type, label, items: [{ id, title, subtitle, link }] }], hidden }
export interface SearchItem {
  id: string;
  title: string;
  subtitle?: string | null;
  link: string;
}
export interface SearchGroup {
  type: string;
  label: string;
  items: SearchItem[];
}
export interface SearchResponse {
  query: string;
  groups: SearchGroup[];
  /** Groups left out because the member's role can't see them. */
  hidden?: string[];
}

export const MIN_QUERY = 2;

/**
 * Only follow links inside the app: a single leading "/" (not "//host"),
 * no scheme, never the admin console. Known server shapes that differ from
 * our routes are mapped (products are under /inventory/products/:id).
 * Returns null for anything else.
 */
export function safeInternalLink(link: unknown): string | null {
  if (typeof link !== "string") return null;
  const l = link.trim();
  if (!l.startsWith("/") || l.startsWith("//") || l.includes("\\") || /^\/admin(\/|$)/.test(l)) return null;
  const product = /^\/inventory\/([a-f0-9]{24})$/i.exec(l);
  if (product) return `/inventory/products/${product[1]}`;
  return l;
}

export function useWorkspaceSearch(q: string) {
  const query = q.trim();
  return useQuery({
    queryKey: ["search", query],
    queryFn: ({ signal }) => api<SearchResponse>("/search", { query: { q: query }, signal }),
    enabled: query.length >= MIN_QUERY,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    retry: false,
  });
}
