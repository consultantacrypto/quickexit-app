import { PRODUCTION_SITE_URL } from "@/lib/siteUrl";
import type { PageLocale } from "@/lib/seo";
import {
  TECH_CATALOG_DATE_MODIFIED,
  techCatalogPageCopy,
  techSkuFromVariant,
} from "@/lib/techRecomandatCopy";
import type { TechPublicProduct } from "@/lib/techRecomandatPublic";
import { withVerifiedAvailability } from "@/lib/verifiedAvailability";

type JsonLd = Record<string, unknown>;

function catalogUrl(locale: PageLocale, origin = PRODUCTION_SITE_URL): string {
  return `${origin.replace(/\/+$/, "")}/${locale}/tech-recomandat`;
}

export function buildTechCatalogJsonLd(
  locale: PageLocale,
  products: TechPublicProduct[],
  origin = PRODUCTION_SITE_URL,
): JsonLd[] {
  const copy = techCatalogPageCopy(locale);
  const site = origin.replace(/\/+$/, "") || PRODUCTION_SITE_URL;
  const pageUrl = catalogUrl(locale, site);

  const breadcrumb: JsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    inLanguage: copy.inLanguage,
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: copy.breadcrumbHome,
        item: `${site}/${locale}`,
      },
      {
        "@type": "ListItem",
        position: 2,
        name: copy.breadcrumbCatalog,
        item: pageUrl,
      },
    ],
  };

  const collection: JsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": `${pageUrl}#webpage`,
    url: pageUrl,
    name: copy.collectionName,
    description: copy.collectionDescription,
    inLanguage: copy.inLanguage,
    dateModified: TECH_CATALOG_DATE_MODIFIED,
    isPartOf: {
      "@type": "WebSite",
      name: "Quick Exit",
      url: site,
    },
    mainEntity: {
      "@type": "ItemList",
      name: copy.itemListName,
      numberOfItems: products.length,
      itemListOrder: "https://schema.org/ItemListOrderAscending",
      itemListElement: products.map((product, index) => {
        const sku = techSkuFromVariant(product.varianta);
        const productNode: JsonLd = {
          "@type": "Product",
          name: product.titlu_ro,
          description: product.descriere_card_ro,
          image: `${site}${product.imagineUrl}`,
          category: product.categorie,
          brand: { "@type": "Brand", name: product.brand },
          url: `${pageUrl}#${product.slug}`,
          offers: withVerifiedAvailability(
            {
              "@type": "Offer",
              price: product.pret_verificat.valoare,
              priceCurrency: product.pret_verificat.moneda,
              url: product.outboundUrl,
            },
            product.disponibilitate_verificata,
          ),
        };
        if (sku) productNode.sku = sku;
        return {
          "@type": "ListItem",
          position: index + 1,
          url: `${pageUrl}#${product.slug}`,
          item: productNode,
        };
      }),
    },
  };

  const faq: JsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    inLanguage: copy.inLanguage,
    url: pageUrl,
    mainEntity: copy.faqs.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };

  return [breadcrumb, collection, faq];
}
