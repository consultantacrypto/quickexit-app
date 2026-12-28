import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { MEDIA_SERVICE_DEDUP_WINDOW_MS } from "@/lib/mediaServiceCommercial";
import type { MediaServicePackageId } from "@/lib/media-packages";

export type MediaServiceInsertRow = {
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
  gdpr_consent: true;
  status: string;
  intent: string;
  payment_method: string;
  payment_status: string;
  fulfillment_status: string;
  amount_ron: number | null;
  currency: string;
  asset_intake: string;
  asset_notes: string | null;
};

export type MediaServiceStore = {
  insert(row: MediaServiceInsertRow): Promise<{ id: string }>;
  findRecentDuplicate(params: {
    phone: string;
    packageId: string;
    listingUrl: string;
    nowMs?: number;
  }): Promise<{ id: string } | null>;
};

function createMediaServiceClient(): SupabaseClient | null {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!supabaseUrl || !serviceRoleKey) return null;
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function createSupabaseMediaServiceStore(
  client: SupabaseClient,
): MediaServiceStore {
  return {
    async insert(row) {
      const { data, error } = await client
        .from("media_service_requests")
        .insert(row)
        .select("id")
        .maybeSingle();
      if (error || !data?.id) {
        throw new Error(error?.message ?? "insert_failed");
      }
      return { id: String(data.id) };
    },
    async findRecentDuplicate({ phone, packageId, listingUrl, nowMs }) {
      const cutoff = new Date(
        (nowMs ?? Date.now()) - MEDIA_SERVICE_DEDUP_WINDOW_MS,
      ).toISOString();
      const { data, error } = await client
        .from("media_service_requests")
        .select("id")
        .eq("phone", phone)
        .eq("package", packageId)
        .eq("listing_url", listingUrl)
        .gte("created_at", cutoff)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return data?.id ? { id: String(data.id) } : null;
    },
  };
}

export function resolveMediaServiceStore(
  override?: MediaServiceStore | null,
): MediaServiceStore | null {
  if (override) return override;
  const client = createMediaServiceClient();
  if (!client) return null;
  return createSupabaseMediaServiceStore(client);
}
