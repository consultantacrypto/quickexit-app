import type { Metadata } from "next";
import { Suspense } from "react";
import { setRequestLocale } from "next-intl/server";
import { MEDIA_SERVICE_PAGE_PATH, MEDIA_SERVICE_SEO } from "@/lib/media-packages";
import { buildPageMetadata, resolvePageLocale } from "@/lib/seo";
import ServiciiMediaClient from "./ServiciiMediaClient";

type PageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ listing?: string | string[] }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  const loc = resolvePageLocale(locale);

  return buildPageMetadata({
    locale: loc,
    title: MEDIA_SERVICE_SEO.title,
    description:
      "Videoclipuri pentru canalele tale, promovare organică pe Instagram, Facebook și YouTube și listare QuickExit inclusă până la 60 de zile.",
    path: MEDIA_SERVICE_PAGE_PATH,
  });
}

export default async function ServiciiMediaPage({ params, searchParams }: PageProps) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const rawListing = Array.isArray(sp.listing) ? sp.listing[0] : sp.listing;
  const listingId = typeof rawListing === "string" ? rawListing.trim() : "";

  return (
    <Suspense fallback={null}>
      <ServiciiMediaClient initialListingId={listingId} />
    </Suspense>
  );
}
