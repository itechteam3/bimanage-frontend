// One-time startup packages, as the backend serves them (GET /public/plans
// and GET /onboarding/startup-packages). The feature list, its labels, the six
// areas and the after-30-days rule are all built on the server from the code
// that grants access (backend src/config/packageCatalogue.js). Nothing here
// types a feature by hand.

export interface PackageFeatureItem {
  key: string;
  label: string;
  /** true: included. false: not included. Text: partly included, in words ("Build and preview only"). */
  value: boolean | string;
}

export interface PackageFeatureGroup {
  /** Start, Source, Sell, Manage, Understand or Grow. */
  area: string;
  items: PackageFeatureItem[];
}

export interface PackageAfterExpiry {
  plan: string;
  planName: string;
  dailyCredits: number | null;
  keepsPaidPlan: boolean;
  /** On during the package and not after: `after` is false (stops) or what's left, in words. */
  stops: Array<{ key: string; label: string; after: boolean | string }>;
  summary: string;
}

export interface PackageOneTime {
  key?: string;
  label: string;
  detail?: string;
}

export interface PackageDetails {
  id: string;
  name: string;
  amount: number;
  currency?: string;
  tagline?: string;
  /** Older one-line summary; shown only when the full list isn't available. */
  summary?: string;
  days?: number;
  /** Raw access flags (for code, not for display). */
  features?: Record<string, boolean | string>;
  includes?: PackageFeatureGroup[];
  afterExpiry?: PackageAfterExpiry;
  oneTime?: PackageOneTime[];
}
