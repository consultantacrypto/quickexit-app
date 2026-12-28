import { getTranslations } from "next-intl/server";
import { Link } from "@/src/i18n/navigation";
import HomeTechCard from "@/app/components/HomeTechCard";
import { techFeaturedForHome, isTechCatalogVisible } from "@/lib/techRecomandat";

const SEE_ALL =
  "group inline-flex items-center gap-1.5 border-b-2 border-transparent text-[11px] font-black uppercase tracking-widest text-neutral-600 underline-offset-4 transition hover:border-black hover:text-black md:text-xs";

function splitHighlight(full: string, highlight: string) {
  const index = full.toLowerCase().indexOf(highlight.toLowerCase());
  if (index < 0) return { before: full, highlight: "", after: "" };
  return {
    before: full.slice(0, index),
    highlight: full.slice(index, index + highlight.length),
    after: full.slice(index + highlight.length),
  };
}

export default async function HomeTechShelf({ locale }: { locale: "ro" | "en" }) {
  if (!isTechCatalogVisible()) return null;

  const t = await getTranslations("Home");
  const title = splitHighlight(t("tech.title"), t("tech.titleHighlight"));
  const localeTag = locale === "en" ? "en-GB" : "ro-RO";
  const products = techFeaturedForHome(localeTag);
  if (products.length === 0) return null;

  return (
    <section
      id="recommended-tech-robots"
      aria-labelledby="recommended-tech-robots-title"
      className="min-w-0 scroll-mt-20 border-t border-gray-100 bg-[#F7F4EC] py-10 md:scroll-mt-32 md:py-14"
    >
      <div className="mx-auto min-w-0 max-w-[1440px] px-4 md:px-8">
        <div className="mb-5 flex flex-col items-start justify-between gap-4 md:mb-6 md:flex-row md:items-end">
          <div>
            <h2
              id="recommended-tech-robots-title"
              className="text-3xl font-black uppercase italic tracking-tight text-black md:text-4xl"
            >
              {title.before}
              <span className="text-[#FFD100]">{title.highlight}</span>
              {title.after}
            </h2>
            <p className="mt-3 max-w-4xl text-xs font-bold leading-snug text-neutral-600 md:text-sm md:leading-relaxed">
              {t("tech.disclosure")}
            </p>
          </div>
          <Link href="/tech-recomandat" className={SEE_ALL}>
            {t("tech.seeAll")}
            <span className="transition-transform duration-300 group-hover:translate-x-1" aria-hidden>
              →
            </span>
          </Link>
        </div>

        <div className="home-tech-rail">
          {products.map((product) => (
            <HomeTechCard
              key={product.id}
              product={
                locale === "en"
                  ? {
                      ...product,
                      titlu_scurt: t(
                        `tech.shortTitles.${product.slug}` as
                          | "tech.shortTitles.bluetti-apex-300"
                          | "tech.shortTitles.eufymake-e1"
                          | "tech.shortTitles.mammotion-luba-4-awd"
                          | "tech.shortTitles.anker-solix-s2000"
                          | "tech.shortTitles.roborock-saros-20",
                      ),
                    }
                  : product
              }
              partnerLabel={t("tech.partner")}
              officialLabel={t("tech.official")}
              emagLabel={t("tech.emag")}
              ctaLabel={
                product.ctaStore === "emag"
                  ? t("tech.ctaEmag")
                  : t("tech.ctaBrand", { brand: product.brand })
              }
            />
          ))}
        </div>
      </div>
    </section>
  );
}
