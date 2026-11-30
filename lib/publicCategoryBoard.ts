import { unstable_cache } from "next/cache";
import { listingCategoryDbName, type ListingCategorySlug } from "@/lib/listingCategories";
import { PUBLIC_AVAILABILITY_OR, PUBLIC_INVENTORY_COLUMNS } from "@/lib/listingInventory";
import { supabase } from "@/lib/supabase";
import {
  listingRows,
  queryToleratingMissingVerifiedQe,
  type VerifiedQeListingRow,
} from "@/lib/verifiedQe";

/** Same public columns the category client refreshes after hydration. */
export const CATEGORY_LISTING_FIELDS =
  `id,title,images,market_price,exit_price,discount,deal_score,sale_strategy,offer_count,highest_offer,expires_at,status,is_seed,category,details,created_at,crypto_payment_mode,crypto_assets,${PUBLIC_INVENTORY_COLUMNS}`;

export type CategoryDemandRow = {
  id: string;
  target_asset: string | null;
  description: string | null;
  budget_min: number | string | null;
  budget: number | string | null;
  category: string | null;
  status: string | null;
  created_at: string | null;
};

export type PublicCategoryBoard = {
  ok: boolean;
  listings: VerifiedQeListingRow[];
  demands: CategoryDemandRow[];
};

const FETCH_TIMEOUT_MS = 8000;

const EMPTY_BOARD: PublicCategoryBoard = { ok: false, listings: [], demands: [] };

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("category board timeout")), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

function demandRows(data: unknown): CategoryDemandRow[] {
  if (!Array.isArray(data)) return [];
  const rows: CategoryDemandRow[] = [];
  for (const item of data) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    if (typeof row.id !== "string" || !row.id) continue;
    rows.push({
      id: row.id,
      target_asset: typeof row.target_asset === "string" ? row.target_asset : null,
      description: typeof row.description === "string" ? row.description : null,
      budget_min:
        typeof row.budget_min === "number" || typeof row.budget_min === "string"
          ? row.budget_min
          : null,
      budget: typeof row.budget === "number" || typeof row.budget === "string" ? row.budget : null,
      category: typeof row.category === "string" ? row.category : null,
      status: typeof row.status === "string" ? row.status : null,
      created_at: typeof row.created_at === "string" ? row.created_at : null,
    });
  }
  return rows;
}

export async function fetchPublicCategoryBoard(
  slug: ListingCategorySlug,
): Promise<PublicCategoryBoard> {
  const categoryName = listingCategoryDbName(slug);
  try {
    const listingsResult = await withTimeout(
      queryToleratingMissingVerifiedQe(
        (fields) =>
          supabase
            .from("listings")
            .select(fields)
            .eq("category", categoryName)
            .eq("status", "active")
            .eq("is_seed", false)
            .or(PUBLIC_AVAILABILITY_OR)
            .order("effective_sort_at", { ascending: false })
            .order("id", { ascending: false }),
        CATEGORY_LISTING_FIELDS,
      ),
      FETCH_TIMEOUT_MS,
    );

    if (listingsResult.error) return EMPTY_BOARD;

    const demandsResult = await withTimeout(
      Promise.resolve(
        supabase
          .from("demands")
          .select("id,target_asset,description,budget_min,budget,category,status,created_at")
          .eq("category", categoryName)
          .eq("status", "active")
          .order("created_at", { ascending: false }),
      ),
      FETCH_TIMEOUT_MS,
    );

    return {
      ok: true,
      listings: listingRows(listingsResult.data),
      demands: demandsResult.error ? [] : demandRows(demandsResult.data),
    };
  } catch {
    return EMPTY_BOARD;
  }
}

const loadCachedCategoryBoard = unstable_cache(
  async (slug: ListingCategorySlug) => {
    const board = await fetchPublicCategoryBoard(slug);
    if (!board.ok) {
      throw new Error("category board unavailable");
    }
    return board;
  },
  ["public-category-board"],
  { revalidate: 300 },
);

/** Cached for ISR. A failed read is not cached, so the next request can retry. */
export async function getPublicCategoryBoard(
  slug: ListingCategorySlug,
): Promise<PublicCategoryBoard> {
  try {
    return await loadCachedCategoryBoard(slug);
  } catch {
    return EMPTY_BOARD;
  }
}
