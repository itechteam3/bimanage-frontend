import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";

// Store channels (backend #123): one store, one catalogue and one shared
// stock record, with a separate buying experience per channel.
// Figma 26 Nov: "Store channel setup", "Retail / Wholesale storefront
// settings", "Product channel visibility", "Channel-specific product details".

export interface VolumeTier {
  minQty: number;
  unitPrice: number;
}

export interface StoreChannels {
  retail: { enabled: boolean; guestCheckout: boolean; customerAccounts: boolean; localPickup: boolean };
  wholesale: {
    enabled: boolean;
    access: "approval" | "invite";
    moq: number | null;
    casePack: number | null;
    minOrderValue: number | null;
    tiers: VolumeTier[];
    buyerMessage: string;
    published: boolean;
    publishedAt: string | null;
  };
}

export interface ProductChannelSettings {
  retail: { visible: boolean };
  wholesale: { visible: boolean; unitPrice: number | null; moq: number | null; casePack: number | null; tiers: VolumeTier[]; description: string | null };
}

export interface ChannelsResponse {
  channels: StoreChannels;
  /** The business's selling channels (Settings → Selling channels). */
  businessChannels: { retail: boolean; wholesale: boolean };
}

export interface ReadinessStep {
  key: string;
  label: string;
  done: boolean;
  detail: string;
}
export interface ChannelReadiness {
  retail: { published: boolean; ready: boolean; steps: ReadinessStep[] };
  wholesale: { published: boolean; ready: boolean; steps: ReadinessStep[] };
}

export type StoreChannelInput = { retail?: Partial<StoreChannels["retail"]>; wholesale?: Partial<Omit<StoreChannels["wholesale"], "published" | "publishedAt">> };
export type ProductChannelInput = { retail?: Partial<ProductChannelSettings["retail"]>; wholesale?: Partial<ProductChannelSettings["wholesale"]> };

export const channelKeys = {
  store: ["store", "channels"] as const,
  readiness: ["store", "channels", "readiness"] as const,
};

export const useStoreChannels = () => useQuery({ queryKey: channelKeys.store, queryFn: () => api<ChannelsResponse>("/store/channels") });
export const useChannelReadiness = (enabled = true) => useQuery({ queryKey: channelKeys.readiness, queryFn: () => api<ChannelReadiness>("/store/channels/readiness"), enabled });

function useRefreshStore() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ["store"] });
}

export function useSaveStoreChannels() {
  const done = useRefreshStore();
  return useMutation({ mutationFn: (body: StoreChannelInput) => api<{ channels: StoreChannels; message: string }>("/store/channels", { method: "PUT", body }), onSuccess: done });
}

export function useSaveProductChannels(id: string) {
  const done = useRefreshStore();
  return useMutation({
    mutationFn: (body: ProductChannelInput) => api<{ channels: ProductChannelSettings; message: string }>(`/store/products/${encodeURIComponent(id)}/channels`, { method: "PUT", body }),
    onSuccess: done,
  });
}

export interface BulkVisibilityResult {
  updated: number;
  skipped: Array<{ id: string; name: string; reason: string }>;
  message: string;
}
export function useBulkVisibility() {
  const done = useRefreshStore();
  return useMutation({
    mutationFn: (body: { ids: string[]; retail?: boolean; wholesale?: boolean }) => api<BulkVisibilityResult>("/store/products/channels/bulk", { method: "PUT", body }),
    onSuccess: done,
  });
}

export function usePublishWholesale() {
  const done = useRefreshStore();
  return useMutation({
    mutationFn: (on: boolean) => api<{ channels: StoreChannels; portalUrl: string; message: string }>(`/store/channels/wholesale/${on ? "publish" : "unpublish"}`, { method: "POST" }),
    onSuccess: done,
  });
}

/** "100–249 units", "500+ units": the range each tier covers. */
export function tierRanges(tiers: VolumeTier[]): Array<VolumeTier & { label: string }> {
  return tiers.map((t, i) => {
    const next = tiers[i + 1];
    return { ...t, label: next ? `${t.minQty.toLocaleString("en-NG")}–${(next.minQty - 1).toLocaleString("en-NG")} units` : `${t.minQty.toLocaleString("en-NG")}+ units` };
  });
}

/** Which of the three setup choices a channel pair is. */
export type ChannelChoice = "retail" | "wholesale" | "both";
export const choiceOf = (c: StoreChannels): ChannelChoice => (c.retail.enabled && c.wholesale.enabled ? "both" : c.wholesale.enabled ? "wholesale" : "retail");
