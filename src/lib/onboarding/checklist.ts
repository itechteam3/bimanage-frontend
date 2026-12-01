import { useState } from "react";
import { NAV_AREAS } from "@/config/navigation";
import type { SetupStep, SetupSteps } from "@/lib/workspace/api";

// The getting-started checklist, grouped by the six areas of the navigation.
// Works with the newer response (backend #135: `area` on each step, `areas`,
// `extraSteps`) and with older servers that only send the original seven.

/** Areas for the original seven steps when the server doesn't say. */
const LEGACY_AREA: Record<string, string> = {
  accountCreated: "start",
  emailVerified: "start",
  businessProfileComplete: "start",
  logoUploaded: "start",
  firstProductAdded: "sell",
  firstOrderCreated: "sell",
  storeCreated: "sell",
};

export interface ChecklistArea {
  key: string;
  label: string;
  steps: SetupStep[];
  /** Counted steps (suggestions left out). */
  total: number;
  completed: number;
}

export interface Checklist {
  areas: ChecklistArea[];
  /** Every counted step, the original seven plus the newer ones. */
  total: number;
  completed: number;
  percentage: number;
  /** All counted steps done. */
  done: boolean;
  /** The first few steps still to do, in area order. */
  next: SetupStep[];
}

export function buildChecklist(data: SetupSteps): Checklist {
  const all = [...(data.steps ?? []), ...(data.extraSteps ?? [])];
  const seen = new Set<string>();
  const steps = all.filter((s) => s && !seen.has(s.key) && seen.add(s.key));
  const areaOf = (s: SetupStep) => s.area ?? LEGACY_AREA[s.key] ?? "start";
  const order = NAV_AREAS.map((a) => ({ key: a.key as string, label: a.label }));
  // Keep any area the server adds that we don't know yet, after ours.
  for (const a of data.areas ?? []) if (!order.some((o) => o.key === a.key)) order.push({ key: a.key, label: a.label });
  const areas = order
    .map(({ key, label }) => {
      const mine = steps.filter((s) => areaOf(s) === key);
      const counted = mine.filter((s) => !s.optional);
      const server = data.areas?.find((a) => a.key === key);
      return { key, label: server?.label ?? label, steps: mine, total: counted.length, completed: counted.filter((s) => s.completed).length };
    })
    .filter((a) => a.steps.length > 0);
  const counted = steps.filter((s) => !s.optional);
  const completed = counted.filter((s) => s.completed).length;
  const total = counted.length;
  return {
    areas,
    total,
    completed,
    percentage: total ? Math.round((completed / total) * 100) : 0,
    done: total > 0 && completed === total,
    next: areas.flatMap((a) => a.steps.filter((s) => !s.completed && !s.optional)).slice(0, 3),
  };
}

const HIDDEN_KEY = "bimanage.checklist.hidden";

/** Hide the dashboard checklist card on this device (the page stays in the menu). */
export function useChecklistHidden() {
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(HIDDEN_KEY) === "1";
    } catch {
      return false;
    }
  });
  const set = (v: boolean) => {
    setHidden(v);
    try {
      if (v) localStorage.setItem(HIDDEN_KEY, "1");
      else localStorage.removeItem(HIDDEN_KEY);
    } catch {
      /* private mode: just for this visit */
    }
  };
  return [hidden, set] as const;
}
