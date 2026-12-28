import { Link } from "@/src/i18n/navigation";
import {
  TECH_COMPARISON_ORDER,
  techCatalogPageCopy,
  techProductHighlight,
} from "@/lib/techRecomandatCopy";
import type { PageLocale } from "@/lib/seo";
import type { TechPublicProduct } from "@/lib/techRecomandatPublic";

type TechCatalogSeoProps = {
  locale: PageLocale;
  products: TechPublicProduct[];
};

export function TechCatalogHero({ locale }: { locale: PageLocale }) {
  const copy = techCatalogPageCopy(locale);
  return (
    <section className="mb-10 rounded-[2rem] border-[3px] border-black bg-black p-8 text-white shadow-[10px_10px_0_0_#FFD100] md:p-12">
      <p className="text-[10px] font-black uppercase tracking-[0.28em] text-[#FFD100]/90 md:text-[11px]">
        {copy.catalogEyebrow}
      </p>
      <h1 className="mt-5 text-3xl font-black uppercase italic leading-[1.05] tracking-tight md:text-5xl">
        {copy.h1}
      </h1>
      <p className="mt-6 max-w-3xl text-sm font-medium leading-relaxed text-neutral-200 md:text-base">
        {copy.disclosure}
      </p>
    </section>
  );
}

export function TechCatalogAeo({ locale }: { locale: PageLocale }) {
  const copy = techCatalogPageCopy(locale);
  return (
    <section className="mb-10 rounded-[2rem] border-[3px] border-black bg-white p-6 shadow-[8px_8px_0_0_rgba(0,0,0,1)] md:p-8">
      <h2 className="text-2xl font-black uppercase italic tracking-tight text-black md:text-3xl">
        {copy.aeoHeading}
      </h2>
      <p className="mt-4 max-w-4xl text-sm font-medium leading-relaxed text-neutral-700 md:text-base">
        {copy.aeoBody}
      </p>
    </section>
  );
}

export function TechCatalogComparison({ locale, products }: TechCatalogSeoProps) {
  const copy = techCatalogPageCopy(locale);
  const bySlug = new Map(products.map((product) => [product.slug, product]));
  const rows = TECH_COMPARISON_ORDER.flatMap((slug) => {
    const product = bySlug.get(slug);
    return product ? [product] : [];
  });

  return (
    <section className="mb-10 rounded-[2rem] border-[3px] border-black bg-white p-6 shadow-[8px_8px_0_0_rgba(0,0,0,1)] md:p-8">
      <h2 className="text-2xl font-black uppercase italic tracking-tight text-black md:text-3xl">
        {copy.comparisonHeading}
      </h2>

      <div className="mt-6 hidden overflow-x-auto md:block">
        <table className="w-full min-w-[720px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b-2 border-black">
              <th className="px-3 py-3 font-black uppercase tracking-widest">{copy.comparisonProduct}</th>
              <th className="px-3 py-3 font-black uppercase tracking-widest">{copy.comparisonCategory}</th>
              <th className="px-3 py-3 font-black uppercase tracking-widest">{copy.comparisonHighlight}</th>
              <th className="px-3 py-3 font-black uppercase tracking-widest">{copy.comparisonPrice}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((product) => (
              <tr key={product.slug} className="border-b border-black/15 align-top">
                <td className="px-3 py-3 font-bold">
                  <a href={`#${product.slug}`} className="underline decoration-[#FFD100] decoration-2 underline-offset-4">
                    {product.titlu_scurt}
                  </a>
                </td>
                <td className="px-3 py-3 font-medium text-neutral-700">{product.categorie}</td>
                <td className="px-3 py-3 font-medium text-neutral-700">
                  {techProductHighlight(product.slug, locale)}
                </td>
                <td className="px-3 py-3 font-black">{product.pret_formatat}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="mt-6 space-y-4 md:hidden">
        {rows.map((product) => (
          <li
            key={product.slug}
            className="rounded-2xl border-2 border-black bg-[#F7F4EC] p-4"
          >
            <p className="text-[11px] font-black uppercase tracking-widest text-neutral-600">
              {product.categorie}
            </p>
            <p className="mt-2 text-base font-black leading-snug">
              <a href={`#${product.slug}`} className="underline decoration-[#FFD100] decoration-2 underline-offset-4">
                {product.titlu_scurt}
              </a>
            </p>
            <p className="mt-2 text-sm font-medium text-neutral-700">
              {techProductHighlight(product.slug, locale)}
            </p>
            <p className="mt-3 text-lg font-black">{product.pret_formatat}</p>
            <a
              href={`#${product.slug}`}
              className="mt-3 inline-flex text-[11px] font-black uppercase tracking-widest underline decoration-[#FFD100] decoration-2 underline-offset-4"
            >
              {copy.comparisonAnchor}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function TechCatalogFaq({ locale }: { locale: PageLocale }) {
  const copy = techCatalogPageCopy(locale);
  return (
    <section className="mt-12 rounded-[2rem] border-[3px] border-black bg-white p-6 shadow-[8px_8px_0_0_rgba(0,0,0,1)] md:p-8">
      <h2 className="text-2xl font-black uppercase italic tracking-tight text-black md:text-3xl">
        {copy.faqHeading}
      </h2>
      <div className="mt-6 space-y-3">
        {copy.faqs.map((item) => (
          <details
            key={item.question}
            className="rounded-2xl border-2 border-black bg-[#F7F4EC] px-4 py-3"
          >
            <summary className="cursor-pointer text-sm font-black leading-snug text-black md:text-base">
              {item.question}
            </summary>
            <p className="mt-3 text-sm font-medium leading-relaxed text-neutral-700">{item.answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

export function TechCatalogRelated({ locale }: { locale: PageLocale }) {
  const copy = techCatalogPageCopy(locale);
  const links = [
    { href: "/categorii/gadgets", label: copy.relatedGadgets },
    { href: "/categorii/imobiliare", label: copy.relatedRealEstate },
    { href: "/categorii/auto", label: copy.relatedAuto },
    { href: "/wallets", label: copy.relatedWallets },
  ] as const;

  return (
    <nav aria-label={copy.relatedHeading} className="mt-10">
      <h2 className="text-lg font-black uppercase italic tracking-tight text-black">{copy.relatedHeading}</h2>
      <ul className="mt-4 flex flex-wrap gap-3">
        {links.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              className="inline-flex rounded-xl border-2 border-black bg-white px-4 py-2 text-[11px] font-black uppercase tracking-widest text-black"
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
