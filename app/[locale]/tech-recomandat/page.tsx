import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { buildPageMetadata, resolvePageLocale } from "@/lib/seo";
import {
  isTechCatalogVisible,
  techCatalogForPage,
  techCategoriesForPage,
} from "@/lib/techRecomandat";
import TechCatalog from "./TechCatalog";

type PageProps = {
  params: Promise<{ locale: string }>;
};

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  if (locale !== "ro") {
    return buildPageMetadata({
      locale: "ro",
      title: "Tech recomandat: roboți și gadgeturi | Quick Exit",
      description:
        "Catalog de roboți și gadgeturi recomandate. Linkuri de partener către magazinele care vând și livrează produsele.",
      path: "/tech-recomandat",
    });
  }

  return buildPageMetadata({
    locale: resolvePageLocale(locale),
    title: "Tech recomandat: roboți și gadgeturi | Quick Exit",
    description:
      "Catalog de roboți și gadgeturi recomandate. Linkuri de partener către magazinele care vând și livrează produsele.",
    path: "/tech-recomandat",
  });
}

export default async function TechRecomandatPage({ params }: PageProps) {
  const { locale } = await params;
  if (locale !== "ro") {
    permanentRedirect("/ro/tech-recomandat");
  }

  setRequestLocale("ro");

  if (!isTechCatalogVisible()) {
    notFound();
  }

  const products = techCatalogForPage("ro-RO");
  const categories = techCategoriesForPage("ro-RO");

  return <TechCatalog products={products} categories={categories} locale="ro" />;
}
