import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createMediaServiceClient } from "@/lib/mediaServiceRequest";
import {
  MEDIA_SERVICE_DEDUP_WINDOW_MS,
  type MediaServiceAssetIntake,
  type MediaServiceFulfillmentStatus,
  type MediaServiceNotifyStatus,
  type MediaServicePaymentMethod,
  type MediaServicePaymentStatus,
} from "@/lib/mediaServiceCommercial";
import type { MediaServicePackageId } from "@/lib/media-packages";

export type MediaServiceRequestRow = {
  id: string;
  created_at: string;
  name: string;
  phone: string;
  whatsapp: string;
  email: string | null;
  package: MediaServicePackageId;
  asset_type: string;
  estimated_value_eur: number | null;
  listing_url: string;
  listing_id: string | null;
  source: string;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  utm_content: string | null;
  utm_term: string | null;
  message: string | null;
  gdpr_consent: boolean;
  status: string;
  intent: string | null;
  payment_method: MediaServicePaymentMethod;
  payment_status: MediaServicePaymentStatus;
  fulfillment_status: MediaServiceFulfillmentStatus;
  amount_ron: number | null;
  currency: string;
  stripe_checkout_session_id: string | null;
  stripe_payment_intent_id: string | null;
  paid_at: string | null;
  cancelled_at: string | null;
  delivered_at: string | null;
  op_confirmed_at: string | null;
  op_confirmed_by: string | null;
  owner_notify_status: MediaServiceNotifyStatus;
  customer_notify_status: MediaServiceNotifyStatus;
  notify_attempts: number;
  last_notify_error: string | null;
  asset_intake: MediaServiceAssetIntake;
  asset_notes: string | null;
};

export type MediaServiceInsertInput = Omit<
  MediaServiceRequestRow,
  | "id"
  | "created_at"
  | "stripe_checkout_session_id"
  | "stripe_payment_intent_id"
  | "paid_at"
  | "cancelled_at"
  | "delivered_at"
  | "op_confirmed_at"
  | "op_confirmed_by"
  | "notify_attempts"
  | "last_notify_error"
> & {
  id?: string;
};

export type MediaServiceStore = {
  insert(row: MediaServiceInsertInput): Promise<MediaServiceRequestRow>;
  findById(id: string): Promise<MediaServiceRequestRow | null>;
  findByCheckoutSession(sessionId: string): Promise<MediaServiceRequestRow | null>;
  findRecentDuplicate(params: {
    phone: string;
    packageId: string;
    listingUrl: string;
    nowMs?: number;
  }): Promise<MediaServiceRequestRow | null>;
  update(
    id: string,
    patch: Partial<MediaServiceRequestRow>,
  ): Promise<MediaServiceRequestRow | null>;
  listFailedNotifications(): Promise<MediaServiceRequestRow[]>;
  hasProcessedEvent(eventId: string): Promise<boolean>;
  markEventProcessed(eventId: string, requestId: string | null): Promise<void>;
};

const memoryRows = new Map<string, MediaServiceRequestRow>();
const memoryEvents = new Map<string, string | null>();

export function resetMediaServiceMemoryStore(): void {
  memoryRows.clear();
  memoryEvents.clear();
}

function cloneRow(row: MediaServiceRequestRow): MediaServiceRequestRow {
  return { ...row };
}

export function createMemoryMediaServiceStore(): MediaServiceStore {
  return {
    async insert(input) {
      const row: MediaServiceRequestRow = {
        ...input,
        id: input.id ?? randomUUID(),
        created_at: new Date().toISOString(),
        stripe_checkout_session_id: null,
        stripe_payment_intent_id: null,
        paid_at: null,
        cancelled_at: null,
        delivered_at: null,
        op_confirmed_at: null,
        op_confirmed_by: null,
        notify_attempts: 0,
        last_notify_error: null,
      };
      memoryRows.set(row.id, row);
      return cloneRow(row);
    },
    async findById(id) {
      const row = memoryRows.get(id);
      return row ? cloneRow(row) : null;
    },
    async findByCheckoutSession(sessionId) {
      for (const row of memoryRows.values()) {
        if (row.stripe_checkout_session_id === sessionId) return cloneRow(row);
      }
      return null;
    },
    async findRecentDuplicate({ phone, packageId, listingUrl, nowMs }) {
      const cutoff = (nowMs ?? Date.now()) - MEDIA_SERVICE_DEDUP_WINDOW_MS;
      const matches = [...memoryRows.values()]
        .filter(
          (row) =>
            row.phone === phone &&
            row.package === packageId &&
            row.listing_url === listingUrl &&
            Date.parse(row.created_at) >= cutoff,
        )
        .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
      return matches[0] ? cloneRow(matches[0]) : null;
    },
    async update(id, patch) {
      const current = memoryRows.get(id);
      if (!current) return null;
      const next = { ...current, ...patch, id: current.id };
      memoryRows.set(id, next);
      return cloneRow(next);
    },
    async listFailedNotifications() {
      return [...memoryRows.values()]
        .filter(
          (row) =>
            row.owner_notify_status === "failed" ||
            row.customer_notify_status === "failed",
        )
        .map(cloneRow);
    },
    async hasProcessedEvent(eventId) {
      return memoryEvents.has(eventId);
    },
    async markEventProcessed(eventId, requestId) {
      memoryEvents.set(eventId, requestId);
    },
  };
}

function asRow(data: Record<string, unknown> | null): MediaServiceRequestRow | null {
  if (!data || typeof data.id !== "string") return null;
  return data as unknown as MediaServiceRequestRow;
}

export function createSupabaseMediaServiceStore(
  client: SupabaseClient,
): MediaServiceStore {
  return {
    async insert(input) {
      const { data, error } = await client
        .from("media_service_requests")
        .insert(input)
        .select("*")
        .maybeSingle();
      if (error || !data) {
        throw new Error(error?.message ?? "insert_failed");
      }
      return data as MediaServiceRequestRow;
    },
    async findById(id) {
      const { data } = await client
        .from("media_service_requests")
        .select("*")
        .eq("id", id)
        .maybeSingle();
      return asRow((data as Record<string, unknown> | null) ?? null);
    },
    async findByCheckoutSession(sessionId) {
      const { data } = await client
        .from("media_service_requests")
        .select("*")
        .eq("stripe_checkout_session_id", sessionId)
        .maybeSingle();
      return asRow((data as Record<string, unknown> | null) ?? null);
    },
    async findRecentDuplicate({ phone, packageId, listingUrl, nowMs }) {
      const cutoff = new Date((nowMs ?? Date.now()) - MEDIA_SERVICE_DEDUP_WINDOW_MS).toISOString();
      const { data } = await client
        .from("media_service_requests")
        .select("*")
        .eq("phone", phone)
        .eq("package", packageId)
        .eq("listing_url", listingUrl)
        .gte("created_at", cutoff)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      return asRow((data as Record<string, unknown> | null) ?? null);
    },
    async update(id, patch) {
      const { data, error } = await client
        .from("media_service_requests")
        .update(patch)
        .eq("id", id)
        .select("*")
        .maybeSingle();
      if (error || !data) return null;
      return data as MediaServiceRequestRow;
    },
    async listFailedNotifications() {
      const { data } = await client
        .from("media_service_requests")
        .select("*")
        .or("owner_notify_status.eq.failed,customer_notify_status.eq.failed")
        .limit(50);
      return (data ?? []) as MediaServiceRequestRow[];
    },
    async hasProcessedEvent(eventId) {
      const { data } = await client
        .from("media_service_webhook_events")
        .select("event_id")
        .eq("event_id", eventId)
        .maybeSingle();
      return Boolean(data?.event_id);
    },
    async markEventProcessed(eventId, requestId) {
      await client.from("media_service_webhook_events").upsert({
        event_id: eventId,
        request_id: requestId,
      });
    },
  };
}

export function isMediaServiceMemoryStoreEnabled(): boolean {
  if (process.env.NODE_ENV === "production") return false;
  if (process.env.VERCEL_ENV === "production") return false;
  return process.env.MEDIA_SERVICE_MEMORY_STORE === "1";
}

export function resolveMediaServiceStore(
  override?: MediaServiceStore | null,
): MediaServiceStore | null {
  if (override) return override;
  if (isMediaServiceMemoryStoreEnabled()) return createMemoryMediaServiceStore();
  const client = createMediaServiceClient();
  if (!client) return null;
  return createSupabaseMediaServiceStore(client);
}
