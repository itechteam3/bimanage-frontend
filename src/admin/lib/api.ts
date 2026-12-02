import { api, ApiError, type RequestOptions } from "@/lib/api/client";
import { adminSession } from "./session";

/**
 * Headers and credentials for every admin call. The admin session is an
 * httpOnly cookie the API sets (security review M4): the page never sees the
 * token. X-Admin-Request is the API's cross-site request check.
 */
export const ADMIN_FETCH: Pick<RequestInit, "credentials"> & { headers: Record<string, string> } = { credentials: "include", headers: { "X-Admin-Request": "1" } };

/**
 * A call to the BiManage API as the signed-in admin. Never sends the business
 * session token. A 401 ends the admin session (the guard sends the admin to
 * /admin/login); other errors are thrown as ApiError for the page to show.
 */
export async function adminApi<T = unknown>(path: string, opts: Omit<RequestOptions, "token" | "auth" | "quiet401" | "credentials"> & { anonymous?: boolean } = {}): Promise<T> {
  const { anonymous, ...rest } = opts;
  try {
    return await api<T>(path, { ...rest, auth: false, quiet401: true, credentials: ADMIN_FETCH.credentials, headers: { ...ADMIN_FETCH.headers, ...rest.headers } });
  } catch (err) {
    if (!anonymous && err instanceof ApiError && err.status === 401) adminSession.clear("ended");
    throw err;
  }
}

/** The message to show for a failed admin call. */
export function adminError(err: unknown, fallback = "Something went wrong. Please try again."): string {
  if (err instanceof ApiError) {
    if (err.kind === "network") return "We couldn't reach BiManage. Check your connection and try again.";
    if (err.kind === "timeout") return "BiManage took too long to answer. Please try again.";
    const m = typeof err.data.message === "string" ? err.data.message : "";
    return m || fallback;
  }
  return fallback;
}

export const fieldOf = (err: unknown): string | undefined => (err instanceof ApiError && typeof err.data.field === "string" ? err.data.field : undefined);

/** A reply attachment, uploaded with the admin session (POST /admin/upload/attachment). */
export function adminUploadAttachment(file: File) {
  const form = new FormData();
  form.append("file", file, file.name);
  return adminApi<import("@/lib/attachments").Attachment>("/admin/upload/attachment", { method: "POST", body: form });
}
