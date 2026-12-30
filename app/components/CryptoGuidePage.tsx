import { Link } from "@/src/i18n/navigation";
import {
  buildCryptoGuideJsonLd,
  getCryptoGuide,
  serializeJsonLd,
  type CryptoGuideBlock,
  type CryptoGuideInline,
  type CryptoGuideSlug,
} from "@/lib/cryptoGuides";
import type { PageLocale } from "@/lib/seo";

type CryptoGuidePageProps = {
  slug: CryptoGuideSlug;
  locale: PageLocale;
};

type GuideSection = {
  title: string;
  blocks: CryptoGuideBlock[];
};

function InlineParts({ parts }: { parts: CryptoGuideInline[] }) {
  return (
    <>
      {parts.map((part, index) => {
        if (part.type === "strong") {
          return <strong key={index}>{part.value}</strong>;
        }
        if (part.type === "link") {
          return (
            <a
              key={index}
              href={part.href}
              className="font-bold underline decoration-[#FFD100] decoration-2 underline-offset-2 hover:text-black"
            >
              {part.label}
            </a>
          );
        }
        return <span key={index}>{part.value}</span>;
      })}
    </>
  );
}

function groupSections(blocks: CryptoGuideBlock[]): GuideSection[] {
  const sections: GuideSection[] = [];
  for (const block of blocks) {
    if (block.type === "h2") {
      sections.push({ title: block.text, blocks: [] });
      continue;
    }
    const current = sections[sections.length - 1];
    if (!current) {
      sections.push({ title: "", blocks: [block] });
      continue;
    }
    current.blocks.push(block);
  }
  return sections;
}

export default function CryptoGuidePage({ slug, locale }: CryptoGuidePageProps) {
  const copy = getCryptoGuide(slug, locale);
  const jsonLd = buildCryptoGuideJsonLd(slug, locale);
  const sections = groupSections(copy.blocks);
  const homeLabel = locale === "en" ? "Quick Exit" : "Quick Exit";
  const faqTitle = locale === "en" ? "Frequently asked questions" : "Întrebări frecvente";

  return (
    <div className="min-h-screen bg-[#F7F4EC] px-4 pb-24 pt-20 font-sans text-black antialiased md:px-8">
      <script
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
        type="application/ld+json"
      />
      <div className="mx-auto max-w-7xl space-y-10">
        <nav
          aria-label="Breadcrumb"
          className="text-[11px] font-bold uppercase tracking-widest text-neutral-500"
        >
          <ol className="flex flex-wrap items-center gap-2">
            <li>
              <Link href="/" className="transition hover:text-black">
                {homeLabel}
              </Link>
            </li>
            <li aria-hidden>/</li>
            <li className="text-black">{copy.breadcrumb}</li>
          </ol>
        </nav>

        <section className="rounded-[2rem] border-[3px] border-black bg-black p-8 text-white shadow-[10px_10px_0_0_#FFD100] md:p-12">
          <p className="text-[10px] font-bold uppercase tracking-[0.28em] text-[#FFD100]/90 md:text-[11px]">
            {locale === "en" ? "Answer-first guide" : "Ghid answer-first"}
          </p>
          <h1 className="mt-4 text-3xl font-black uppercase italic leading-tight md:text-5xl">
            {copy.h1}
          </h1>
        </section>

        {sections.map((section) => (
          <section
            key={section.title}
            className="rounded-[2rem] border-[3px] border-black bg-white p-8 shadow-[8px_8px_0_0_rgba(0,0,0,1)] md:p-10"
          >
            {section.title ? (
              <h2 className="text-2xl font-black uppercase italic tracking-tight">{section.title}</h2>
            ) : null}
            <div className="mt-6 space-y-4">
              {section.blocks.map((block, index) => {
                if (block.type === "p") {
                  return (
                    <p
                      key={index}
                      className="text-sm font-medium leading-relaxed text-neutral-700 md:text-base"
                    >
                      <InlineParts parts={block.parts} />
                    </p>
                  );
                }
                if (block.type === "h2") return null;
                const ListTag = block.type === "ol" ? "ol" : "ul";
                return (
                  <ListTag
                    key={index}
                    className={`space-y-3 pl-6 text-sm font-medium leading-relaxed text-neutral-700 md:text-base ${
                      block.type === "ol" ? "list-decimal" : "list-disc"
                    }`}
                  >
                    {block.items.map((item, itemIndex) => (
                      <li key={itemIndex}>
                        <InlineParts parts={item} />
                      </li>
                    ))}
                  </ListTag>
                );
              })}
            </div>
          </section>
        ))}

        <section className="rounded-[2rem] border-[3px] border-black bg-white p-8 shadow-[8px_8px_0_0_rgba(0,0,0,1)] md:p-10">
          <h2 className="text-2xl font-black uppercase italic tracking-tight">{faqTitle}</h2>
          <div className="mt-6 space-y-6">
            {copy.faqs.map((faq) => (
              <div key={faq.question}>
                <h3 className="text-base font-black tracking-tight md:text-lg">{faq.question}</h3>
                <p className="mt-2 text-sm font-medium leading-relaxed text-neutral-700 md:text-base">
                  {faq.answer}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
