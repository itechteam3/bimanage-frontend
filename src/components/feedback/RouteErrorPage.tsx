import { useEffect, useState } from "react";
import { useRouteError } from "react-router-dom";
import { IconRefresh, IconWifiOff } from "@tabler/icons-react";
import { isOffline, isStaleBuildError, reloadForNewVersion } from "@/lib/reloadOnce";
import { reloader } from "./VersionBanner";

/**
 * Shown instead of the router's default "Unexpected Application Error!".
 * A page file missing after a deploy reloads once on its own; anything else
 * gets a plain message and a Reload button. Offline (the page file couldn't
 * download), it says so and opens the page again once the connection is back.
 */
export function RouteErrorPage() {
  const error = useRouteError();
  const stale = isStaleBuildError(error);
  const [offline] = useState(() => stale && isOffline());
  const [reloading, setReloading] = useState(false);

  useEffect(() => {
    if (offline) {
      const back = () => {
        setReloading(true);
        reloader.reload();
      };
      window.addEventListener("online", back);
      return () => window.removeEventListener("online", back);
    }
    if (stale && reloadForNewVersion()) setReloading(true);
  }, [stale, offline]);
  // A real crash (not a stale build after a deploy) goes to error tracking.
  useEffect(() => {
    if (!stale) void import("@/lib/monitoring/sentry").then((m) => m.reportError(error, "route"));
  }, [stale, error]);

  if (offline && !reloading) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-surface-page px-4">
        <section role="alert" className="flex w-full max-w-dialog flex-col items-center gap-3 rounded-2xl bg-surface-card p-6 text-center shadow-card">
          <span aria-hidden="true" className="flex size-12 items-center justify-center rounded-xl bg-surface-tint-blue text-ink-brand">
            <IconWifiOff className="size-6" />
          </span>
          <h1 className="text-title-lg text-ink-strong">You're offline</h1>
          <p className="text-body-sm text-ink-muted">This page couldn't load without a connection. It opens on its own when you're back online.</p>
          <button type="button" onClick={() => reloader.reload()} className="min-h-11 rounded-lg bg-brand-navy px-5 text-body-lg-medium text-white">
            Try again
          </button>
        </section>
      </main>
    );
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-surface-page px-4">
      <section role="alert" className="flex w-full max-w-dialog flex-col items-center gap-3 rounded-2xl bg-surface-card p-6 text-center shadow-card">
        <span aria-hidden="true" className="flex size-12 items-center justify-center rounded-xl bg-surface-tint-blue text-ink-brand">
          <IconRefresh className="size-6" />
        </span>
        <h1 className="text-title-lg text-ink-strong">{reloading ? "Updating BiManage…" : stale ? "BiManage has been updated" : "Something went wrong"}</h1>
        <p className="text-body-sm text-ink-muted">
          {reloading ? "Loading the latest version." : stale ? "Reload to get the latest version." : "Please reload the page. If it keeps happening, contact support."}
        </p>
        {!reloading && (
          <div className="flex flex-wrap justify-center gap-2">
            <button type="button" onClick={() => reloader.reload()} className="min-h-11 rounded-lg bg-brand-navy px-5 text-body-lg-medium text-white">
              Reload
            </button>
            <a href="/dashboard" className="flex min-h-11 items-center rounded-lg px-4 text-body-lg-medium text-ink-brand">
              Go to dashboard
            </a>
          </div>
        )}
      </section>
    </main>
  );
}
