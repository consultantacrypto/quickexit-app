import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import CryptoGuidePage from "@/app/components/CryptoGuidePage";
import { cryptoGuidePath, getCryptoGuide } from "@/lib/cryptoGuides";
import { buildPageMetadata, resolvePageLocale } from "@/lib/seo";

const SLUG = "anunturi-cu-plata-crypto" as const;

type PageProps = {
  params: Promise<{ locale: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  const loc = resolvePageLocale(locale);
  const copy = getCryptoGuide(SLUG, loc);

  return buildPageMetadata({
    locale: loc,
    title: copy.title,
    description: copy.description,
    path: cryptoGuidePath(SLUG),
  });
}

export default async function AnunturiCuPlataCryptoGuidePage({ params }: PageProps) {
  const { locale } = await params;
  const loc = resolvePageLocale(locale);
  setRequestLocale(loc);
  return <CryptoGuidePage slug={SLUG} locale={loc} />;
}
