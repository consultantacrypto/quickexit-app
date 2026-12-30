"use client";

import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/src/i18n/navigation";
import Image from "next/image";
import { ShieldCheck, Wallet } from "lucide-react";
import { companyInfo } from "@/lib/company";
import CookieSettingsButton from "./CookieSettingsButton";

const footerLink = "text-xs font-bold uppercase italic text-neutral-400 transition-colors hover:text-[#FFD100]";

const backedByLink =
  "inline-flex items-center justify-center px-2 py-1.5 transition-opacity duration-200";

function BackedByPrograms() {
  const t = useTranslations("Footer");

  return (
    <div className="border-b border-neutral-900">
      <div className="mx-auto flex max-w-7xl flex-col items-center gap-4 px-4 py-5 sm:flex-row sm:justify-center sm:gap-8">
        <p className="max-w-xs text-center text-[10px] font-black uppercase tracking-[0.16em] text-neutral-500 sm:max-w-none sm:text-left">
          {t("backedBy.label")}
        </p>
        <ul className="flex w-full flex-wrap items-center justify-center gap-x-4 gap-y-3 sm:w-auto sm:gap-x-8">
          <li className="flex basis-[calc(50%-0.5rem)] justify-center sm:basis-auto">
            <a
              href="https://www.cartesia.ai/startups"
              target="_blank"
              rel="noopener noreferrer"
              className={`${backedByLink} group relative`}
            >
              <Image
                src="/brand/backed-by/cartesia-startups-white.svg"
                alt={t("backedBy.cartesiaAlt")}
                width={311}
                height={32}
                className="h-4 w-auto opacity-80 transition-opacity duration-200 group-hover:opacity-0 group-focus-visible:opacity-0 sm:h-[18px]"
                unoptimized
              />
              <Image
                src="/brand/backed-by/cartesia-startups-inverted.svg"
                alt=""
                width={604}
                height={62}
                className="absolute inset-0 m-auto h-4 w-auto opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100 sm:h-[18px]"
                unoptimized
                aria-hidden
              />
            </a>
          </li>
          <li className="flex basis-[calc(50%-0.5rem)] justify-center sm:basis-auto">
            <a
              href="https://www.cloudflare.com/forstartups/"
              target="_blank"
              rel="noopener noreferrer"
              className={backedByLink}
            >
              <span className="inline-flex items-center rounded-md bg-white px-2 py-1">
                <Image
                  src="/brand/backed-by/cloudflare-logo.png"
                  alt={t("backedBy.cloudflareAlt")}
                  width={512}
                  height={173}
                  className="h-7 w-auto sm:h-8"
                />
              </span>
            </a>
          </li>
          <li className="flex basis-[calc(50%-0.5rem)] justify-center sm:basis-auto">
            <a
              href="https://amplitude.com/startups"
              target="_blank"
              rel="noopener noreferrer"
              className={backedByLink}
            >
              <Image
                src="/brand/backed-by/amplitude-logo-white.svg"
                alt={t("backedBy.amplitudeAlt")}
                width={3840}
                height={800}
                className="h-5 w-auto opacity-90 sm:h-[22px]"
                unoptimized
              />
            </a>
          </li>
        </ul>
      </div>
    </div>
  );
}

function DiditKycTrustBadge({ className = "" }: { className?: string }) {
  const t = useTranslations("Didit");

  return (
    <a
      href="https://www.didit.me/"
      target="_blank"
      rel="noopener noreferrer"
      aria-label={t("trustBadgeAriaLabel")}
      className={`group inline-flex items-center gap-2.5 rounded-xl border-[3px] border-black bg-[#FDFCF8] px-3.5 py-2.5 text-black shadow-[4px_4px_0_0_#FFD100] transition duration-200 hover:-translate-y-0.5 hover:shadow-[2px_2px_0_0_#FFD100] dark:border-neutral-600 dark:bg-neutral-900 dark:text-white dark:shadow-[4px_4px_0_0_rgba(255,209,0,0.85)] ${className}`.trim()}
    >
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 border-black bg-[#FFD100] text-black dark:border-[#FFD100]">
        <ShieldCheck size={16} strokeWidth={2.5} aria-hidden />
      </span>
      <span className="flex flex-col leading-tight">
        <span className="text-[9px] font-black uppercase tracking-[0.14em] text-neutral-600 dark:text-neutral-400">
          {t("securedBy")}
        </span>
        <span className="text-[11px] font-black uppercase italic tracking-tight text-black dark:text-[#FFD100]">
          {t("brandName")}
        </span>
      </span>
    </a>
  );
}

export default function Footer({ showTechRecomandat = false }: { showTechRecomandat?: boolean }) {
  const t = useTranslations("Footer");
  const tNav = useTranslations("Navigation");
  const tCat = useTranslations("Categories");
  const locale = useLocale();
  const aboutMediaHref =
    locale === "en" ? "https://quickexitmedia.com/en/about" : "https://quickexitmedia.com/despre";

  return (
    <footer className="border-t-8 border-[#FFD100] bg-neutral-950 pb-10 text-white">
      <BackedByPrograms />
      <div className="mx-auto max-w-7xl px-4 pt-16 md:pt-20">
        <div className="mb-16 grid grid-cols-1 gap-12 md:grid-cols-2 lg:grid-cols-5 lg:gap-10">
          <div className="space-y-6 lg:col-span-1">
            <Image
              src="/brand/logo-horizontal-dark.svg"
              alt={t("brandName")}
              width={1041}
              height={249}
              className="h-10 w-auto md:h-11"
              unoptimized
            />
            <p className="text-sm font-bold italic leading-relaxed text-neutral-400">{t("tagline")}</p>
            <p className="text-[11px] font-semibold leading-relaxed text-neutral-500">{t("accountHint")}</p>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500">{companyInfo.legalName}</p>
            <div className="flex w-fit items-center gap-2 rounded-lg border border-neutral-800 px-4 py-2 text-[10px] font-black uppercase tracking-widest">
              <span>{t("madeInRomania")}</span>
              <span className="text-base">🇷🇴</span>
            </div>
          </div>

          <div>
            <h4 className="mb-6 text-sm font-black uppercase tracking-widest text-[#FFD100]">{t("platform.title")}</h4>
            <ul className="mb-8 space-y-4">
              <li>
                <Link href="/cum-functioneaza" className={footerLink}>
                  {t("platform.howItWorks")}
                </Link>
              </li>
              <li>
                <Link href="/wallets" className={`${footerLink} inline-flex items-center gap-2`}>
                  <Wallet className="h-3.5 w-3.5" aria-hidden />
                  {tNav("wallets")}
                </Link>
              </li>
              <li>
                <Link href="/ghid/anunturi-cu-plata-crypto" className={footerLink}>
                  {t("platform.cryptoGuide")}
                </Link>
              </li>
              {showTechRecomandat ? (
                <li>
                  <Link href="/tech-recomandat" className={footerLink}>
                    {tNav("techRecommended")}
                  </Link>
                </li>
              ) : null}
              <li>
                <Link href="/tarife" className={footerLink}>
                  {t("platform.pricing")}
                </Link>
              </li>
              <li>
                <Link href="/media" className={footerLink}>
                  {t("platform.media")}
                </Link>
              </li>
              <li>
                <a href={aboutMediaHref} className={footerLink}>
                  {t("platform.aboutMedia")}
                </a>
              </li>
              <li>
                <Link href="/evaluare" className={footerLink}>
                  {t("platform.evaluation")}
                </Link>
              </li>
              <li>
                <Link href="/capital-disponibil" className={footerLink}>
                  {t("platform.capitalAvailable")}
                </Link>
              </li>
            </ul>

            <Link href="/tarife">
              <button
                type="button"
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#FFD100] py-4 text-[10px] font-black italic uppercase tracking-widest text-black shadow-[4px_4px_0_0_rgba(255,255,255,0.15)] transition-all hover:translate-y-1 hover:shadow-none"
              >
                <span>{t("platform.specialOffersCta")}</span>
                <span>→</span>
              </button>
            </Link>
          </div>

          <div>
            <h4 className="mb-6 text-sm font-black uppercase tracking-widest text-[#FFD100]">
              {t("legal.title")}
            </h4>
            <ul className="space-y-4">
              <li>
                <Link href="/termeni" className={footerLink}>
                  {t("legal.terms")}
                </Link>
              </li>
              <li>
                <Link href="/confidentialitate" className={footerLink}>
                  {t("legal.privacy")}
                </Link>
              </li>
              <li>
                <Link href="/cookies" className={footerLink}>
                  {t("legal.cookies")}
                </Link>
              </li>
              <li>
                <CookieSettingsButton className={`${footerLink} text-left`}>
                  {t("legal.cookieSettings")}
                </CookieSettingsButton>
              </li>
              <li>
                <Link href="/contact" className={footerLink}>
                  {t("legal.contact")}
                </Link>
              </li>
              <li>
                <Link href="/bmk" className={footerLink}>
                  {t("legal.bmk")}
                </Link>
              </li>
              <li>
                <a
                  href={`mailto:${companyInfo.publicEmail}?subject=${encodeURIComponent(t("legal.feedbackSubject"))}`}
                  className={footerLink}
                >
                  {t("legal.feedback")}
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="mb-6 text-sm font-black uppercase tracking-widest text-[#FFD100]">{t("categoriesTitle")}</h4>
            <ul className="space-y-4 text-[10px] font-black uppercase italic text-neutral-500">
              <li>
                <Link href="/categorii/auto" className="transition-colors hover:text-[#FFD100]">
                  {tCat("auto")}
                </Link>
              </li>
              <li>
                <Link href="/categorii/imobiliare" className="transition-colors hover:text-[#FFD100]">
                  {tCat("realEstate")}
                </Link>
              </li>
              <li>
                <Link href="/categorii/lux" className="transition-colors hover:text-[#FFD100]">
                  {tCat("luxury")}
                </Link>
              </li>
              <li>
                <Link href="/categorii/business" className="transition-colors hover:text-[#FFD100]">
                  {tCat("business")}
                </Link>
              </li>
              <li>
                <Link href="/categorii/gadgets" className="transition-colors hover:text-[#FFD100]">
                  {tCat("gadgetsTech")}
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="mb-6 text-sm font-black uppercase tracking-widest text-[#FFD100]">{t("protection.title")}</h4>
            <div className="space-y-4">
              <a
                href="https://anpc.ro/"
                target="_blank"
                rel="noopener noreferrer"
                className="group block rounded-xl border border-neutral-800 p-4 transition-colors hover:border-[#FFD100]"
              >
                <span className="text-[10px] font-black uppercase tracking-widest text-neutral-500 transition-colors group-hover:text-[#FFD100]">
                  {t("protection.anpc")}
                </span>
                <p className="mt-1 text-[9px] uppercase text-neutral-600">{t("protection.anpcDescription")}</p>
              </a>
              <a
                href="https://ec.europa.eu/consumers/odr/"
                target="_blank"
                rel="noopener noreferrer"
                className="group block rounded-xl border border-neutral-800 p-4 transition-colors hover:border-[#FFD100]"
              >
                <span className="text-[10px] font-black uppercase tracking-widest text-neutral-500 transition-colors group-hover:text-[#FFD100]">
                  {t("protection.odr")}
                </span>
                <p className="mt-1 text-[9px] uppercase text-neutral-600">{t("protection.odrDescription")}</p>
              </a>
            </div>
          </div>
        </div>

        <div className="flex flex-col items-center justify-between gap-8 border-t border-neutral-900 pt-10 md:flex-row md:items-end">
          <p className="text-center text-[10px] font-medium italic leading-relaxed text-neutral-400 md:text-left">
            {companyInfo.copyright}
          </p>

          <div className="flex flex-col items-center gap-5 sm:flex-row sm:flex-wrap sm:justify-end">
            <DiditKycTrustBadge />
            <div className="flex max-w-md items-center gap-8 opacity-70 transition-all hover:opacity-100">
              <div className="text-[10px] font-black italic leading-snug tracking-tight text-white underline decoration-[#FFD100] decoration-2">
                {t("securePayments")}
              </div>
              <div className="flex gap-4">
                <span className="text-[10px] font-black italic text-white">{t("visa")}</span>
                <span className="text-[10px] font-black italic text-white">{t("mastercard")}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
