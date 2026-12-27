"use client";

import { useState, useEffect } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname } from "@/src/i18n/navigation";
import {
  HeaderAuthDesktop,
  HeaderAuthMobile,
  useHeaderAuth,
} from "./HeaderAuth";
import { Wallet } from "lucide-react";
import LanguageSwitcher from "./LanguageSwitcher";

const AuthModal = dynamic(() => import("./AuthModal"), {
  ssr: false,
  loading: () => null,
});

const navLinkClass =
  "text-[11px] font-black uppercase tracking-widest text-neutral-700 transition-colors hover:text-black xl:text-xs";

const MEDIA_HEADER_UTM =
  "utm_source=quickexit_ro&utm_medium=nav&utm_campaign=header_servicii_media";

function mediaServicesHeaderHref(locale: string): string {
  const origin =
    locale === "en" ? "https://quickexitmedia.com/en/" : "https://quickexitmedia.com/";
  return `${origin}?${MEDIA_HEADER_UTM}`;
}

export default function Header({ showTechRecomandat = false }: { showTechRecomandat?: boolean }) {
  const t = useTranslations("Navigation");
  const locale = useLocale();
  const pathname = usePathname();
  const mediaHeaderHref = mediaServicesHeaderHref(locale);
  const mediaActive = pathname === "/servicii-media" || pathname.startsWith("/servicii-media/");
  const [isOpen, setIsOpen] = useState(false);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const { user, logout } = useHeaderAuth();

  useEffect(() => {
    if (user) {
      setIsAuthOpen(false);
    }
  }, [user]);

  return (
    <>
      <header className="fixed top-0 left-0 right-0 z-50 flex h-16 items-center border-b border-black/10 bg-[#F7F4EC]/95 shadow-[0_4px_20px_rgba(0,0,0,0.04)] backdrop-blur-md md:h-28">
        <div className="mx-auto flex w-full max-w-[1440px] items-center justify-between px-4 md:px-8">
          <div className="flex shrink-0 items-center gap-3">
            <Link
              href="/"
              className="mr-3 block shrink-0 transition-transform hover:scale-105 lg:mr-6"
            >
              <Image
                src="/brand/logo-horizontal-light.svg"
                alt={t("logoAlt")}
                width={1041}
                height={249}
                className="h-9 w-auto sm:h-10 md:h-12 lg:h-10 xl:h-12"
                priority
                unoptimized
              />
            </Link>
          </div>

          <div className="hidden items-center gap-3 lg:flex xl:gap-6">
            <nav className="flex items-center gap-4 xl:gap-5" aria-label={t("mainMenu")}>
              <a
                href={mediaHeaderHref}
                target="_blank"
                rel="noopener noreferrer"
                aria-current={mediaActive ? "page" : undefined}
                className={`${navLinkClass} ${mediaActive ? "border-b-2 border-[#FFD100] pb-0.5 text-black" : "border-b-2 border-transparent pb-0.5"}`}
              >
                {t("mediaServices")}
              </a>
              <Link href="/cum-functioneaza" className={navLinkClass}>
                {t("howItWorks")}
              </Link>
              {showTechRecomandat ? (
                <Link href="/tech-recomandat" className={navLinkClass}>
                  {t("techRecommended")}
                </Link>
              ) : null}
              <Link
                href="/capital-disponibil"
                className="group flex items-center gap-2 text-[11px] font-black uppercase tracking-widest text-neutral-700 italic transition-colors hover:text-black xl:text-xs"
              >
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#FFD100] opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-yellow-500" />
                </span>
                <span className="border-b-2 border-transparent pb-0.5 transition-colors group-hover:border-[#FFD100]">
                  {t("buyerOffers")}
                </span>
              </Link>
            </nav>

            <div className="h-6 w-px bg-black/15" aria-hidden />

            <HeaderAuthDesktop
              user={user}
              onOpenAuth={() => setIsAuthOpen(true)}
              onLogout={logout}
            />

            <Link
              href="/posteaza-cerere"
              className="rounded-xl border-2 border-black bg-white px-3.5 py-2.5 text-[11px] font-black uppercase tracking-widest text-black shadow-[3px_3px_0_0_rgba(0,0,0,1)] transition hover:-translate-y-px hover:border-[#FFD100] xl:px-4 xl:text-xs"
            >
              {t("buyWithCash")}
            </Link>

            <Link
              href="/pune-anunt"
              className="rounded-2xl border-2 border-black bg-[#FFD100] px-4 py-2.5 text-[11px] font-black uppercase tracking-widest text-black italic shadow-[4px_4px_0_0_rgba(0,0,0,1)] transition hover:-translate-y-px hover:bg-black hover:text-[#FFD100] xl:px-5 xl:py-3 xl:text-xs"
            >
              {t("postListing")}
            </Link>

            <LanguageSwitcher />
          </div>

          <div className="flex items-center gap-2 lg:hidden">
            <LanguageSwitcher />
            <button
              type="button"
              onClick={() => setIsOpen(true)}
              className="inline-flex h-11 w-11 items-center justify-center text-black"
              aria-label={t("openMenu")}
              aria-expanded={isOpen}
              aria-controls="mobile-main-menu"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={2.5}
                stroke="currentColor"
                className="h-7 w-7"
                aria-hidden
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M3.75 9h16.5m-16.5 6.75h16.5"
                />
              </svg>
            </button>
          </div>
        </div>
      </header>

      <div
        id="mobile-main-menu"
        className={`fixed inset-0 z-[60] bg-[#F7F4EC] transition-transform duration-500 ${
          isOpen ? "translate-x-0" : "pointer-events-none translate-x-full"
        }`}
        inert={!isOpen}
        aria-hidden={!isOpen}
        role={isOpen ? "dialog" : undefined}
        aria-modal={isOpen ? true : undefined}
        aria-label={isOpen ? t("mainMenu") : undefined}
      >
        <div className="flex h-full flex-col">
          <div className="flex h-16 items-center justify-between border-b border-black/10 px-4 md:px-6">
            <Image
              src="/brand/logo-horizontal-light.svg"
              alt={t("logoAlt")}
              width={1041}
              height={249}
              className="h-8 w-auto sm:h-9 md:h-10"
              unoptimized
            />
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-gray-100 text-black"
              aria-label={t("closeMenu")}
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={2.5}
                stroke="currentColor"
                className="h-6 w-6"
                aria-hidden
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </button>
          </div>

          <div className="flex flex-grow flex-col items-center justify-center gap-5 overflow-y-auto px-6 py-8">
            <a
              href={mediaHeaderHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setIsOpen(false)}
              aria-current={mediaActive ? "page" : undefined}
              className={`w-full rounded-[2rem] border-4 border-black py-4 text-center text-lg font-black uppercase tracking-widest italic shadow-[6px_6px_0_0_rgba(0,0,0,1)] ${mediaActive ? "bg-[#FFD100]" : "bg-white"}`}
            >
              {t("mediaServices")}
            </a>

            <Link
              href="/cum-functioneaza"
              onClick={() => setIsOpen(false)}
              className="w-full rounded-[2rem] border-4 border-black bg-white py-4 text-center text-lg font-black uppercase tracking-widest italic shadow-[6px_6px_0_0_rgba(0,0,0,1)]"
            >
              {t("howItWorks")}
            </Link>

            <HeaderAuthMobile
              user={user}
              onOpenAuth={() => setIsAuthOpen(true)}
              onLogout={logout}
              onCloseMenu={() => setIsOpen(false)}
            />

            <Link
              href="/capital-disponibil"
              onClick={() => setIsOpen(false)}
              className="flex w-full items-center justify-center gap-3 rounded-[2rem] border-4 border-black bg-[#FDFCF8] py-5 text-center text-lg font-black uppercase tracking-widest italic shadow-[6px_6px_0_0_rgba(0,0,0,1)]"
            >
              <span className="relative flex h-3 w-3">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#FFD100] opacity-75" />
                <span className="relative inline-flex h-3 w-3 rounded-full bg-yellow-500" />
              </span>
              {t("buyerOffers")}
            </Link>

            <Link
              href="/posteaza-cerere"
              onClick={() => setIsOpen(false)}
              className="w-full rounded-[2rem] border-4 border-black bg-white py-5 text-center text-lg font-black uppercase tracking-widest italic shadow-[6px_6px_0_0_rgba(0,0,0,1)]"
            >
              {t("buyWithCash")}
            </Link>

            <Link
              href="/wallets"
              onClick={() => setIsOpen(false)}
              className="inline-flex items-center justify-center gap-2 py-1 text-sm font-semibold uppercase tracking-[0.16em] text-neutral-600"
            >
              <Wallet className="h-4 w-4" aria-hidden />
              {t("wallets")}
            </Link>

            {showTechRecomandat ? (
              <Link
                href="/tech-recomandat"
                onClick={() => setIsOpen(false)}
                className="inline-flex items-center justify-center py-1 text-sm font-semibold uppercase tracking-[0.16em] text-neutral-600"
              >
                {t("techRecommended")}
              </Link>
            ) : null}

            <Link
              href="/pune-anunt"
              onClick={() => setIsOpen(false)}
              className="w-full rounded-[2rem] border-4 border-black bg-[#FFD100] py-5 text-center text-lg font-black uppercase tracking-widest italic shadow-[6px_6px_0_0_rgba(0,0,0,1)]"
            >
              {t("postListing")}
            </Link>
          </div>
        </div>
      </div>

      {isAuthOpen ? (
        <AuthModal isOpen={isAuthOpen} onClose={() => setIsAuthOpen(false)} />
      ) : null}
    </>
  );
}
