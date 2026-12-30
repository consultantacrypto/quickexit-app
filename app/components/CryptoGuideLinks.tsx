import { Link } from "@/src/i18n/navigation";
import {
  CRYPTO_GUIDE_LINK_LABELS,
  cryptoGuidePath,
  type CryptoGuideSlug,
} from "@/lib/cryptoGuides";
import type { PageLocale } from "@/lib/seo";

type CryptoGuideLinksProps = {
  locale: PageLocale;
  slugs: CryptoGuideSlug[];
  title?: string;
  tone?: "dark" | "light";
};

export default function CryptoGuideLinks({
  locale,
  slugs,
  title,
  tone = "light",
}: CryptoGuideLinksProps) {
  if (slugs.length === 0) return null;

  const linkClass =
    tone === "dark"
      ? "inline-block rounded-xl border-2 border-[#FFD100] bg-transparent px-4 py-2 text-[11px] font-black uppercase tracking-widest text-[#FFD100] transition hover:bg-[#FFD100] hover:text-black"
      : "inline-block rounded-xl border-2 border-black bg-white px-4 py-2 text-[11px] font-black uppercase tracking-widest text-black transition hover:bg-[#FFD100]";

  return (
    <nav aria-label={title ?? (locale === "en" ? "Crypto payment guides" : "Ghiduri crypto")}>
      {title ? (
        <h2
          className={`text-sm font-black uppercase italic tracking-tight md:text-base ${
            tone === "dark" ? "text-[#FFD100]" : "text-black"
          }`}
        >
          {title}
        </h2>
      ) : null}
      <ul className={`flex flex-wrap gap-3 ${title ? "mt-4" : ""}`}>
        {slugs.map((slug) => (
          <li key={slug}>
            <Link href={cryptoGuidePath(slug)} className={linkClass}>
              {CRYPTO_GUIDE_LINK_LABELS[slug][locale]}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
