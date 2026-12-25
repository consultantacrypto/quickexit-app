import { randomUUID } from "node:crypto";
import { Pool } from "pg";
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
  conversion_token_hash: string | null;
  owner_notify_attempts: number;
  customer_notify_attempts: number;
  owner_notify_last_attempt_at: string | null;
  customer_notify_last_attempt_at: string | null;
  notify_next_retry_at: string | null;
  notify_exhausted: boolean;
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
  | "owner_notify_attempts"
  | "customer_notify_attempts"
  | "owner_notify_last_attempt_at"
  | "customer_notify_last_attempt_at"
  | "notify_next_retry_at"
  | "notify_exhausted"
  | "conversion_token_hash"
> & {
  id?: string;
  conversion_token_hash?: string | null;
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
  listFailedNotifications(nowIso?: string): Promise<MediaServiceRequestRow[]>;
  listNotifyRecoveryQueue(): Promise<MediaServiceRequestRow[]>;
  hasProcessedEvent(eventId: string): Promise<boolean>;
  markEventProcessed(eventId: string, requestId: string | null): Promise<void>;
  recordConversionEvent(
    requestId: string,
    eventName: "payment_confirmed" | "order_delivered",
  ): Promise<{ recorded: boolean; duplicate: boolean }>;
  hasConversionEvent(
    requestId: string,
    eventName: "payment_confirmed" | "order_delivered",
  ): Promise<boolean>;
};

const memoryRows = new Map<string, MediaServiceRequestRow>();
const memoryEvents = new Map<string, string | null>();
const memoryConversions = new Set<string>();

export function resetMediaServiceMemoryStore(): void {
  memoryRows.clear();
  memoryEvents.clear();
  memoryConversions.clear();
}

function cloneRow(row: MediaServiceRequestRow): MediaServiceRequestRow {
  return { ...row };
}

function conversionKey(requestId: string, eventName: string): string {
  return `${requestId}:${eventName}`;
}

function iso(value: unknown): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

function normalizePgRow(row: Record<string, unknown> | undefined): MediaServiceRequestRow | null {
  if (!row || typeof row.id !== "string") return null;
  return {
    ...(row as unknown as MediaServiceRequestRow),
    created_at: iso(row.created_at) ?? new Date().toISOString(),
    paid_at: iso(row.paid_at),
    cancelled_at: iso(row.cancelled_at),
    delivered_at: iso(row.delivered_at),
    op_confirmed_at: iso(row.op_confirmed_at),
    owner_notify_last_attempt_at: iso(row.owner_notify_last_attempt_at),
    customer_notify_last_attempt_at: iso(row.customer_notify_last_attempt_at),
    notify_next_retry_at: iso(row.notify_next_retry_at),
    amount_ron: row.amount_ron == null ? null : Number(row.amount_ron),
    estimated_value_eur:
      row.estimated_value_eur == null ? null : Number(row.estimated_value_eur),
    notify_exhausted: Boolean(row.notify_exhausted),
  };
}

function isRetryDue(row: MediaServiceRequestRow, nowIso: string): boolean {
  const failed =
    row.owner_notify_status === "failed" || row.customer_notify_status === "failed";
  if (!failed || row.notify_exhausted) return false;
  if (!row.notify_next_retry_at) return true;
  return Date.parse(row.notify_next_retry_at) <= Date.parse(nowIso);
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
        conversion_token_hash: input.conversion_token_hash ?? null,
        owner_notify_attempts: 0,
        customer_notify_attempts: 0,
        owner_notify_last_attempt_at: null,
        customer_notify_last_attempt_at: null,
        notify_next_retry_at: null,
        notify_exhausted: false,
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
    async listFailedNotifications(nowIso = new Date().toISOString()) {
      return [...memoryRows.values()].filter((row) => isRetryDue(row, nowIso)).map(cloneRow);
    },
    async listNotifyRecoveryQueue() {
      return [...memoryRows.values()]
        .filter(
          (row) =>
            row.owner_notify_status === "failed" ||
            row.customer_notify_status === "failed" ||
            row.notify_exhausted,
        )
        .map(cloneRow);
    },
    async hasProcessedEvent(eventId) {
      return memoryEvents.has(eventId);
    },
    async markEventProcessed(eventId, requestId) {
      memoryEvents.set(eventId, requestId);
    },
    async recordConversionEvent(requestId, eventName) {
      const key = conversionKey(requestId, eventName);
      if (memoryConversions.has(key)) return { recorded: false, duplicate: true };
      memoryConversions.add(key);
      return { recorded: true, duplicate: false };
    },
    async hasConversionEvent(requestId, eventName) {
      return memoryConversions.has(conversionKey(requestId, eventName));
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
    async listFailedNotifications(nowIso = new Date().toISOString()) {
      const { data } = await client
        .from("media_service_requests")
        .select("*")
        .eq("notify_exhausted", false)
        .or("owner_notify_status.eq.failed,customer_notify_status.eq.failed")
        .limit(50);
      return ((data ?? []) as MediaServiceRequestRow[]).filter((row) => isRetryDue(row, nowIso));
    },
    async listNotifyRecoveryQueue() {
      const { data } = await client
        .from("media_service_requests")
        .select("*")
        .or(
          "owner_notify_status.eq.failed,customer_notify_status.eq.failed,notify_exhausted.eq.true",
        )
        .limit(100);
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
    async recordConversionEvent(requestId, eventName) {
      const { error } = await client.from("media_service_conversion_events").insert({
        request_id: requestId,
        event_name: eventName,
      });
      if (!error) return { recorded: true, duplicate: false };
      if (String(error.code) === "23505") return { recorded: false, duplicate: true };
      throw new Error(error.message);
    },
    async hasConversionEvent(requestId, eventName) {
      const { data } = await client
        .from("media_service_conversion_events")
        .select("request_id")
        .eq("request_id", requestId)
        .eq("event_name", eventName)
        .maybeSingle();
      return Boolean(data?.request_id);
    },
  };
}

let pgPool: Pool | null = null;

function getPgPool(): Pool | null {
  const url = process.env.MEDIA_SERVICE_DATABASE_URL?.trim();
  if (!url) return null;
  if (!pgPool) {
    pgPool = new Pool({ connectionString: url, max: 4 });
  }
  return pgPool;
}

export function createPostgresMediaServiceStore(pool = getPgPool()): MediaServiceStore | null {
  if (!pool) return null;
  return {
    async insert(input) {
      const result = await pool.query(
        `INSERT INTO public.media_service_requests (
          name, phone, whatsapp, email, package, asset_type, estimated_value_eur,
          listing_url, listing_id, source, utm_source, utm_medium, utm_campaign,
          utm_content, utm_term, message, gdpr_consent, status, intent, payment_method,
          payment_status, fulfillment_status, amount_ron, currency, owner_notify_status,
          customer_notify_status, asset_intake, asset_notes, conversion_token_hash
        ) VALUES (
          $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,
          $21,$22,$23,$24,$25,$26,$27,$28,$29
        ) RETURNING *`,
        [
          input.name,
          input.phone,
          input.whatsapp,
          input.email,
          input.package,
          input.asset_type,
          input.estimated_value_eur,
          input.listing_url,
          input.listing_id,
          input.source,
          input.utm_source,
          input.utm_medium,
          input.utm_campaign,
          input.utm_content,
          input.utm_term,
          input.message,
          input.gdpr_consent,
          input.status,
          input.intent,
          input.payment_method,
          input.payment_status,
          input.fulfillment_status,
          input.amount_ron,
          input.currency,
          input.owner_notify_status,
          input.customer_notify_status,
          input.asset_intake,
          input.asset_notes,
          input.conversion_token_hash,
        ],
      );
      return normalizePgRow(result.rows[0]) as MediaServiceRequestRow;
    },
    async findById(id) {
      const result = await pool.query(
        `SELECT * FROM public.media_service_requests WHERE id = $1`,
        [id],
      );
      return normalizePgRow(result.rows[0]);
    },
    async findByCheckoutSession(sessionId) {
      const result = await pool.query(
        `SELECT * FROM public.media_service_requests WHERE stripe_checkout_session_id = $1`,
        [sessionId],
      );
      return normalizePgRow(result.rows[0]);
    },
    async findRecentDuplicate({ phone, packageId, listingUrl, nowMs }) {
      const cutoff = new Date((nowMs ?? Date.now()) - MEDIA_SERVICE_DEDUP_WINDOW_MS).toISOString();
      const result = await pool.query(
        `SELECT * FROM public.media_service_requests
         WHERE phone = $1 AND package = $2 AND listing_url = $3 AND created_at >= $4
         ORDER BY created_at DESC LIMIT 1`,
        [phone, packageId, listingUrl, cutoff],
      );
      return normalizePgRow(result.rows[0]);
    },
    async update(id, patch) {
      const entries = Object.entries(patch).filter(([key]) => key !== "id" && key !== "created_at");
      if (!entries.length) return this.findById(id);
      const sets = entries.map(([key], index) => `${key} = $${index + 2}`);
      const values = entries.map(([, value]) => value);
      const result = await pool.query(
        `UPDATE public.media_service_requests SET ${sets.join(", ")} WHERE id = $1 RETURNING *`,
        [id, ...values],
      );
      return normalizePgRow(result.rows[0]);
    },
    async listFailedNotifications(nowIso = new Date().toISOString()) {
      const result = await pool.query(
        `SELECT * FROM public.media_service_requests
         WHERE notify_exhausted = false
           AND (owner_notify_status = 'failed' OR customer_notify_status = 'failed')
           AND (notify_next_retry_at IS NULL OR notify_next_retry_at <= $1)
         LIMIT 50`,
        [nowIso],
      );
      return result.rows.map((row) => normalizePgRow(row)!).filter(Boolean);
    },
    async listNotifyRecoveryQueue() {
      const result = await pool.query(
        `SELECT * FROM public.media_service_requests
         WHERE owner_notify_status = 'failed'
            OR customer_notify_status = 'failed'
            OR notify_exhausted = true
         ORDER BY created_at DESC
         LIMIT 100`,
      );
      return result.rows.map((row) => normalizePgRow(row)!).filter(Boolean);
    },
    async hasProcessedEvent(eventId) {
      const result = await pool.query(
        `SELECT event_id FROM public.media_service_webhook_events WHERE event_id = $1`,
        [eventId],
      );
      return Boolean(result.rows[0]);
    },
    async markEventProcessed(eventId, requestId) {
      await pool.query(
        `INSERT INTO public.media_service_webhook_events (event_id, request_id)
         VALUES ($1, $2)
         ON CONFLICT (event_id) DO NOTHING`,
        [eventId, requestId],
      );
    },
    async recordConversionEvent(requestId, eventName) {
      try {
        await pool.query(
          `INSERT INTO public.media_service_conversion_events (request_id, event_name)
           VALUES ($1, $2)`,
          [requestId, eventName],
        );
        return { recorded: true, duplicate: false };
      } catch (error) {
        const code = (error as { code?: string }).code;
        if (code === "23505") return { recorded: false, duplicate: true };
        throw error;
      }
    },
    async hasConversionEvent(requestId, eventName) {
      const result = await pool.query(
        `SELECT request_id FROM public.media_service_conversion_events
         WHERE request_id = $1 AND event_name = $2`,
        [requestId, eventName],
      );
      return Boolean(result.rows[0]);
    },
  };
}

export function isMediaServiceMemoryStoreEnabled(): boolean {
  if (process.env.NODE_ENV === "production") return false;
  if (process.env.VERCEL_ENV === "production") return false;
  return process.env.MEDIA_SERVICE_MEMORY_STORE === "1";
}

export function isMediaServicePostgresStoreEnabled(): boolean {
  if (process.env.VERCEL_ENV === "production") return false;
  return Boolean(process.env.MEDIA_SERVICE_DATABASE_URL?.trim());
}

export function resolveMediaServiceStore(
  override?: MediaServiceStore | null,
): MediaServiceStore | null {
  if (override) return override;
  if (isMediaServiceMemoryStoreEnabled()) return createMemoryMediaServiceStore();
  if (isMediaServicePostgresStoreEnabled()) return createPostgresMediaServiceStore();
  const client = createMediaServiceClient();
  if (!client) return null;
  return createSupabaseMediaServiceStore(client);
}
