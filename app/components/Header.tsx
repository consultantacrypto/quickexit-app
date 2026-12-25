"use client";

import { useState, useEffect } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { Link } from "@/src/i18n/navigation";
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
  "whitespace-nowrap text-[10px] font-black uppercase tracking-wide text-neutral-700 transition-colors hover:text-black xl:text-xs xl:tracking-widest";

export default function Header() {
  const t = useTranslations("Navigation");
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
        <div className="mx-auto flex w-full max-w-[1440px] items-center justify-between gap-2 px-4 xl:gap-3 xl:px-8">
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-3">
            <Link
              href="/"
              className="block shrink-0 transition-transform hover:scale-105"
            >
              <Image
                src="/brand/logo-horizontal-light.svg"
                alt={t("logoAlt")}
                width={1041}
                height={249}
                className="h-8 w-auto sm:h-10 md:h-12 lg:h-8 xl:h-12"
                priority
                unoptimized
              />
            </Link>
            <Link
              href="/servicii-media"
              className="inline-block shrink-0 text-[9px] font-black uppercase leading-[1.15] tracking-wide text-neutral-700 hover:text-black sm:whitespace-nowrap sm:text-[11px] sm:tracking-widest lg:text-[10px] lg:tracking-wide xl:text-xs xl:tracking-widest"
            >
              <span className="sm:hidden">
                {t("mediaServices").split(" ")[0]}
                <br />
                {t("mediaServices").split(" ").slice(1).join(" ")}
              </span>
              <span className="hidden sm:inline">{t("mediaServices")}</span>
            </Link>
            <span className="hidden h-5 w-px bg-black/15 xl:block" aria-hidden />
          </div>

          <div className="hidden items-center gap-1.5 lg:ml-3 lg:flex xl:ml-3 xl:gap-4">
            <nav className="flex items-center gap-2 xl:gap-4" aria-label={t("mainMenu")}>
              <Link href="/" className={navLinkClass}>
                {t("home")}
              </Link>
              <Link href="/cum-functioneaza" className={navLinkClass}>
                {t("howItWorks")}
              </Link>
              <Link
                href="/capital-disponibil"
                className="group flex items-center gap-1.5 whitespace-nowrap text-[10px] font-black uppercase tracking-wide text-neutral-700 italic transition-colors hover:text-black xl:gap-2 xl:text-xs xl:tracking-widest"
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
              className="rounded-xl border-2 border-black bg-white px-2.5 py-2 text-[10px] font-black uppercase tracking-wide text-black shadow-[3px_3px_0_0_rgba(0,0,0,1)] transition hover:-translate-y-px hover:border-[#FFD100] xl:px-4 xl:py-2.5 xl:text-xs xl:tracking-widest"
            >
              {t("buyWithCash")}
            </Link>

            <Link
              href="/pune-anunt"
              className="rounded-2xl border-2 border-black bg-[#FFD100] px-2.5 py-2 text-[10px] font-black uppercase tracking-wide text-black italic shadow-[4px_4px_0_0_rgba(0,0,0,1)] transition hover:-translate-y-px hover:bg-black hover:text-[#FFD100] xl:px-5 xl:py-3 xl:text-xs xl:tracking-widest"
            >
              {t("postListing")}
            </Link>

            <LanguageSwitcher />
          </div>

          <div className="flex shrink-0 items-center gap-2 lg:hidden">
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
            <Link
              href="/"
              onClick={() => setIsOpen(false)}
              className="w-full rounded-[2rem] border-4 border-black bg-white py-4 text-center text-lg font-black uppercase tracking-widest italic shadow-[6px_6px_0_0_rgba(0,0,0,1)]"
            >
              {t("home")}
            </Link>

            <Link
              href="/servicii-media"
              onClick={() => setIsOpen(false)}
              className="w-full rounded-[2rem] border-4 border-black bg-white py-4 text-center text-lg font-black uppercase tracking-widest italic shadow-[6px_6px_0_0_rgba(0,0,0,1)]"
            >
              {t("mediaServices")}
            </Link>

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
