import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { isPubliclyAvailableStatus, PUBLIC_AVAILABILITY_OR } from "@/lib/listingInventory";
import { queryToleratingMissingVerifiedQe } from "@/lib/verifiedQe";
import { toPublicListingPayload, toPublicListingPayloads } from "@/lib/publicListingPayload";

export type ListingSeoRow = {
  id: string;
  title: string | null;
  category: string | null;
  exit_price: number | null;
  images: string[] | null;
  description: string | null;
  status: string | null;
  is_seed: boolean | null;
  details?: Record<string, unknown> | null;
};

export type PublicListingRow = ListingSeoRow & {
  /**
   * Owner id stays on the public detail payload because AnuntClient opens
   * negotiation_rooms with seller_id and blocks own-listing offers.
   * Card/similar queries omit this field.
   */
  user_id?: string | null;
  market_price?: number | null;
  discount?: number | null;
  deal_score?: number | null;
  sale_strategy?: string | null;
  offer_count?: number | string | null;
  highest_offer?: number | null;
  expires_at?: string | null;
  details?: Record<string, unknown> | null;
  crypto_payment_mode?: string | null;
  crypto_assets?: string[] | null;
  listing_kind?: string | null;
  availability_status?: string | null;
  verified_qe?: boolean | null;
  /** Set only on sanitized public payloads. Not a database column. */
  scheduleViewingCta?: boolean;
  [key: string]: unknown;
};

export type SellerProfileRow = {
  id: string;
  full_name: string | null;
  kyc_status: string | null;
  user_type: string | null;
  created_at: string | null;
};

export type ListingSellerContext = {
  profile: SellerProfileRow | null;
  otherListings: PublicListingRow[];
  activeCount: number | null;
};

export const SELLER_PUBLIC_LISTING_STATUS = "active";
export const SELLER_PUBLIC_LISTING_IS_SEED = false;

const LISTING_CARD_FIELDS = [
  "id",
  "title",
  "images",
  "market_price",
  "exit_price",
  "discount",
  "deal_score",
  "sale_strategy",
  "offer_count",
  "highest_offer",
  "expires_at",
  "status",
  "is_seed",
  "category",
  "description",
  "created_at",
  "details",
  "crypto_payment_mode",
  "crypto_assets",
  "listing_kind",
  "availability_status",
].join(",");

/** Same public listing columns plus owner id. See PublicListingRow.user_id. */
const LISTING_DETAIL_FIELDS = `${LISTING_CARD_FIELDS},user_id`;

function getEnv(name: string): string | null {
  const v = process.env[name];
  if (!v || !v.trim()) return null;
  return v.trim();
}

/** Same public ISR window as the homepage, /anunturi, /cauta and /licitatii. */
export const PUBLIC_LISTING_PAGE_REVALIDATE_SECONDS = 60;

export type PublicListingReadCache = { revalidate: number };

function createServerSupabase(cache?: PublicListingReadCache): SupabaseClient | null {
  const supabaseUrl = getEnv("NEXT_PUBLIC_SUPABASE_URL");
  const supabaseAnonKey = getEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  if (!supabaseUrl || !supabaseAnonKey) return null;
  const revalidate =
    cache && Number.isFinite(cache.revalidate) && cache.revalidate > 0
      ? cache.revalidate
      : null;

  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: (url, options) => {
        // cache: "no-store" forces the route dynamic. Listing detail opts into
        // the route revalidate window instead. Other callers stay uncached.
        if (revalidate == null) {
          return fetch(url, {
            ...options,
            cache: "no-store",
          });
        }
        const rest = { ...(options ?? {}) };
        delete (rest as { cache?: RequestCache }).cache;
        // force-cache is required for fetches that send an apikey header.
        // The route revalidate window still refreshes them.
        return fetch(url, {
          ...rest,
          cache: "force-cache",
          next: { revalidate },
        });
      },
    },
  });
}

export async function fetchPublicListingSeoRow(
  id: string,
  cache?: PublicListingReadCache,
): Promise<ListingSeoRow | null> {
  const listingId = typeof id === "string" ? id.trim() : "";
  if (!listingId) return null;

  const supabase = createServerSupabase(cache);
  if (!supabase) {
    console.warn("listingSeo.fetchPublicListingSeoRow missing env");
    return null;
  }

  const { data, error } = await supabase
    .from("listings")
    .select(
      [
        "id",
        "title",
        "category",
        "exit_price",
        "images",
        "description",
        "status",
        "is_seed",
        "details",
      ].join(",")
    )
    .eq("id", listingId)
    .eq("status", "active")
    .eq("is_seed", false)
    .or(PUBLIC_AVAILABILITY_OR)
    .maybeSingle();

  if (error) {
    console.warn("listingSeo.fetchPublicListingSeoRow failed", {
      listingId,
      code: error.code ?? null,
      message: error.message ?? null,
    });
    return null;
  }
  if (!data) return null;
  return toPublicListingPayload(data as unknown as ListingSeoRow);
}

export async function fetchPublicListingDetail(
  id: string,
  cache?: PublicListingReadCache,
): Promise<PublicListingRow | null> {
  const listingId = typeof id === "string" ? id.trim() : "";
  if (!listingId) return null;

  const supabase = createServerSupabase(cache);
  if (!supabase) return null;

  const { data, error } = await queryToleratingMissingVerifiedQe(
    (fields) =>
      supabase
        .from("listings")
        .select(fields)
        .eq("id", listingId)
        .eq("status", "active")
        .eq("is_seed", false)
        .or(PUBLIC_AVAILABILITY_OR)
        .maybeSingle(),
    LISTING_DETAIL_FIELDS,
  );

  if (error || !data) return null;
  if (!isPubliclyAvailableStatus((data as { availability_status?: unknown }).availability_status)) {
    return null;
  }
  return toPublicListingPayload(data as unknown as PublicListingRow);
}

export async function fetchListingSellerContext(
  userId: string,
  listingId: string,
  cache?: PublicListingReadCache,
): Promise<ListingSellerContext> {
  const supabase = createServerSupabase(cache);
  if (!supabase) {
    return { profile: null, otherListings: [], activeCount: null };
  }

  const [profileRes, othersRes, countRes] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name, kyc_status, user_type, created_at")
      .eq("id", userId)
      .maybeSingle(),
    queryToleratingMissingVerifiedQe(
      (fields) =>
        supabase
          .from("listings")
          .select(fields)
          .eq("user_id", userId)
          .eq("status", SELLER_PUBLIC_LISTING_STATUS)
          .eq("is_seed", SELLER_PUBLIC_LISTING_IS_SEED)
          .or(PUBLIC_AVAILABILITY_OR)
          .neq("id", listingId)
          .order("effective_sort_at", { ascending: false })
          .order("id", { ascending: false })
          .limit(3),
      LISTING_CARD_FIELDS,
    ),
    supabase
      .from("listings")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("status", SELLER_PUBLIC_LISTING_STATUS)
      .eq("is_seed", SELLER_PUBLIC_LISTING_IS_SEED),
  ]);

  return {
    profile: (profileRes.data as SellerProfileRow | null) ?? null,
    otherListings: toPublicListingPayloads((othersRes.data ?? []) as unknown as PublicListingRow[]),
    activeCount: countRes.count ?? null,
  };
}

export async function fetchSimilarListings(
  category: string,
  listingId: string,
  cache?: PublicListingReadCache,
): Promise<PublicListingRow[]> {
  const supabase = createServerSupabase(cache);
  if (!supabase) return [];

  const { data } = await queryToleratingMissingVerifiedQe(
    (fields) =>
      supabase
        .from("listings")
        .select(fields)
        .eq("category", category)
        .eq("status", "active")
        .eq("is_seed", false)
        .or(PUBLIC_AVAILABILITY_OR)
        .neq("id", listingId)
        .limit(3),
    LISTING_CARD_FIELDS,
  );

  return toPublicListingPayloads((data ?? []) as unknown as PublicListingRow[]);
}

export async function fetchFutureMobilityListings(): Promise<PublicListingRow[]> {
  const supabase = createServerSupabase();
  if (!supabase) return [];

  const { data, error } = await queryToleratingMissingVerifiedQe(
    (fields) =>
      supabase
        .from("listings")
        .select(fields)
        .eq("status", "active")
        .eq("is_seed", false)
        .or(PUBLIC_AVAILABILITY_OR)
        .filter("details->>collection", "eq", "future_mobility")
        .order("effective_sort_at", { ascending: false })
        .order("id", { ascending: false }),
    LISTING_CARD_FIELDS,
  );

  if (error) {
    console.warn("listingSeo.fetchFutureMobilityListings failed", {
      code: error.code ?? null,
      message: error.message ?? null,
    });
    return [];
  }

  return toPublicListingPayloads((data ?? []) as unknown as PublicListingRow[]);
}
