import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import AnunturiClient from "./AnunturiClient";
import { parseListingsCategoryParam } from "@/lib/listingCategories";
import { PAGE_METADATA_COPY } from "@/lib/pageMetadataCopy";
import { buildPageMetadata, resolvePageLocale } from "@/lib/seo";
import { PUBLIC_AVAILABILITY_OR, PUBLIC_INVENTORY_COLUMNS } from "@/lib/listingInventory";
import { supabase } from "@/lib/supabase";
import { listingRows, queryToleratingMissingVerifiedQe } from "@/lib/verifiedQe";
import { toPublicListingPayloads } from "@/lib/publicListingPayload";

export const revalidate = 60;

type PageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ category?: string; crypto?: string; catalog?: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  const loc = resolvePageLocale(locale);
  const copy = PAGE_METADATA_COPY.anunturi[loc];

  return buildPageMetadata({
    locale: loc,
    title: copy.title,
    description: copy.description,
    path: "/anunturi",
  });
}

export default async function AnunturiPage({ params, searchParams }: PageProps) {
  const { locale } = await params;
  const { category, crypto, catalog } = await searchParams;
  const catalogOnly = catalog === "1";
  setRequestLocale(locale);
  const activeSlug = parseListingsCategoryParam(category ?? null);

  const { data, error } = await queryToleratingMissingVerifiedQe(
    (fields) =>
      supabase
        .from("listings")
        .select(fields)
        .eq("status", "active")
        .eq("is_seed", false)
        .or(PUBLIC_AVAILABILITY_OR)
        .order("effective_sort_at", { ascending: false })
        .order("id", { ascending: false }),
    `id,title,images,market_price,exit_price,discount,deal_score,sale_strategy,offer_count,highest_offer,expires_at,status,is_seed,category,created_at,details,crypto_payment_mode,crypto_assets,${PUBLIC_INVENTORY_COLUMNS}`,
  );

  if (error) {
    return (
      <AnunturiClient listings={[]} fetchError activeSlug={activeSlug} cryptoOnly={crypto === "1"} catalogOnly={catalogOnly} />
    );
  }

  return (
    <AnunturiClient
      listings={toPublicListingPayloads(listingRows(data))}
      fetchError={false}
      activeSlug={activeSlug}
      cryptoOnly={crypto === "1"}
      catalogOnly={catalogOnly}
    />
  );
}
