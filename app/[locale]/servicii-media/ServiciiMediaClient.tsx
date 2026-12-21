"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Link } from "@/src/i18n/navigation";
import {
  MEDIA_SERVICE_ASSET_OPTIONS,
  MEDIA_SERVICE_FAQ,
  MEDIA_SERVICE_HOW_STEPS,
  MEDIA_SERVICE_PACKAGE_IDS,
  MEDIA_SERVICE_PACKAGES,
  MEDIA_SERVICE_SCOPE_LABELS,
  MEDIA_SERVICE_SHOOTING_GUIDE,
  mediaServicePackageCta,
  recommendMediaServicePackage,
  type MediaServiceAssetType,
  type MediaServicePackageId,
} from "@/lib/media-packages";
import { MEDIA_SERVICE_BANK_TRANSFER } from "@/lib/mediaServiceCommercial";
import {
  persistMediaServiceConversionClaim,
  persistMediaServiceUtm,
  syncServerVerifiedMediaServiceConversions,
  trackMediaServiceFunnelEvent,
} from "@/lib/mediaServiceFunnel";
import MediaPhoneShowcase, { PhoneFrame } from "./MediaPhoneShowcase";

const LISTING_ID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type Props = {
  initialListingId?: string;
};

function listingPrefillUrl(listingId: string): string {
  if (typeof window === "undefined") return "";
  return `${window.location.origin}/ro/anunt/${listingId}`;
}

export default function ServiciiMediaClient({ initialListingId = "" }: Props) {
  const searchParams = useSearchParams();
  const listingFromQuery = (searchParams.get("listing") || initialListingId).trim();
  const listingId = LISTING_ID_RE.test(listingFromQuery) ? listingFromQuery : "";

  const [assetType, setAssetType] = useState<MediaServiceAssetType>("auto");
  const [estimatedValue, setEstimatedValue] = useState("");
  const [packageOverride, setPackageOverride] = useState<MediaServicePackageId | null>(null);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [whatsappSame, setWhatsappSame] = useState(true);
  const [whatsapp, setWhatsapp] = useState("");
  const [email, setEmail] = useState("");
  const [listingUrlOverride, setListingUrlOverride] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [gdpr, setGdpr] = useState(false);
  const [website, setWebsite] = useState("");
  const [manualFallback, setManualFallback] = useState(false);
  const [assetNotes, setAssetNotes] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"lead" | "bank_transfer">("lead");
  const [listingChoice, setListingChoice] = useState<"authorize" | "decline" | "">("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const recommended = useMemo(
    () => recommendMediaServicePackage(assetType, estimatedValue === "" ? null : Number(estimatedValue)),
    [assetType, estimatedValue],
  );
  const packageId = packageOverride ?? recommended;
  const listingUrl =
    listingUrlOverride ?? (listingId ? listingPrefillUrl(listingId) : "");

  const selectedNote = MEDIA_SERVICE_ASSET_OPTIONS.find((item) => item.id === assetType)?.note;
  const ctaKind = mediaServicePackageCta(packageId);

  useEffect(() => {
    persistMediaServiceUtm(searchParams.toString());
    trackMediaServiceFunnelEvent("view_service", { locale: "ro" });
    void syncServerVerifiedMediaServiceConversions();
  }, [searchParams]);

  const validateClient = (): string | null => {
    if (name.trim().length < 2) return "Introdu numele.";
    const phoneDigits = phone.replace(/[\s\-().]/g, "");
    if (!/^(\+40|0040|0)?7\d{8}$/.test(phoneDigits) && !/^\+407\d{8}$/.test(phoneDigits)) {
      return "Introdu un număr de telefon din România, în format +40.";
    }
    if (!whatsappSame) {
      const waDigits = whatsapp.replace(/[\s\-().]/g, "");
      if (!/^(\+40|0040|0)?7\d{8}$/.test(waDigits) && !/^\+407\d{8}$/.test(waDigits)) {
        return "Introdu un număr WhatsApp din România, în format +40.";
      }
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return "Email invalid.";
    }
    if (manualFallback) {
      if (assetNotes.trim().length < 20) {
        return "Descrie activul în cel puțin 20 de caractere pentru fallback-ul manual.";
      }
    } else {
      try {
        const parsed = new URL(listingUrl);
        if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
          return "Introdu un link valid către anunț.";
        }
      } catch {
        return "Introdu un link valid către anunț.";
      }
    }
    if (!listingChoice) return "Alege dacă vrei listarea QuickExit inclusă sau o refuzi.";
    if (!gdpr) return "Trebuie să accepți prelucrarea datelor.";
    return null;
  };

  const submit = async (intent: "order" | "quote") => {
    setError(null);
    setSuccess(null);
    const clientError = validateClient();
    if (clientError) {
      setError(clientError);
      return;
    }
    setSubmitting(true);
    const utm = persistMediaServiceUtm(searchParams.toString());
    if (intent === "order") {
      trackMediaServiceFunnelEvent(
        "begin_checkout",
        { package_id: packageId, payment_method: paymentMethod, locale: "ro" },
        { onceKey: `${packageId}:${paymentMethod}` },
      );
    }

    try {
      const response = await fetch("/api/media-service/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          phone,
          whatsappSameAsPhone: whatsappSame,
          whatsapp: whatsappSame ? phone : whatsapp,
          email,
          package:
            intent === "quote"
              ? "custom"
              : packageId === "custom"
                ? recommended === "custom"
                  ? "accelerare"
                  : recommended
                : packageId,
          assetType,
          estimatedValueEur: estimatedValue,
          listingUrl: manualFallback ? undefined : listingUrl,
          listingId: listingId || undefined,
          message,
          gdprConsent: gdpr,
          intent,
          website,
          paymentMethod,
          listingChoice,
          manualFallback,
          assetNotes: manualFallback ? assetNotes : undefined,
          utmSource: utm.utm_source || searchParams.get("utm_source"),
          utmMedium: utm.utm_medium || searchParams.get("utm_medium"),
          utmCampaign: utm.utm_campaign || searchParams.get("utm_campaign"),
          utmContent: utm.utm_content || searchParams.get("utm_content"),
          utmTerm: utm.utm_term || searchParams.get("utm_term"),
        }),
      });

      const data = (await response.json().catch(() => null)) as {
        success?: boolean;
        error?: string;
        message?: string;
        checkoutUrl?: string;
        requestId?: string;
        conversionToken?: string;
      } | null;

      if (!response.ok || !data?.success) {
        setError(data?.error || "Cererea nu a putut fi trimisă. Încearcă din nou.");
        return;
      }

      if (data.requestId && data.conversionToken) {
        persistMediaServiceConversionClaim({
          requestId: data.requestId,
          conversionToken: data.conversionToken,
        });
      }

      if (data.checkoutUrl) {
        window.location.href = data.checkoutUrl;
        return;
      }

      void syncServerVerifiedMediaServiceConversions();

      trackMediaServiceFunnelEvent(
        "generate_lead",
        { package_id: packageId, locale: "ro" },
        { onceKey: packageId },
      );
      setSuccess(data.message || "Te contactăm în cel mult 24h");
    } catch {
      setError("Cererea nu a putut fi trimisă. Încearcă din nou.");
    } finally {
      setSubmitting(false);
    }
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void submit(ctaKind);
  };

  return (
    <div className="min-h-screen bg-[#F7F4EC] px-4 pb-28 pt-8 font-sans text-neutral-900 antialiased selection:bg-[#FFD100]/40 md:px-8 md:pt-16">
      <div className="mx-auto max-w-7xl space-y-10 md:space-y-16">
        <nav
          aria-label="Breadcrumb"
          className="text-[11px] font-bold uppercase tracking-widest text-neutral-500"
        >
          <ol className="flex flex-wrap items-center gap-2">
            <li>
              <Link href="/" className="transition hover:text-black">
                Acasă
              </Link>
            </li>
            <li aria-hidden>/</li>
            <li className="text-black">Servicii Media</li>
          </ol>
        </nav>

        <header className="overflow-hidden rounded-[2rem] border-[3px] border-black bg-black text-white shadow-[10px_10px_0_0_#FFD100]">
          <div className="grid gap-6 p-5 md:grid-cols-[1.15fr_0.85fr] md:items-center md:gap-8 md:p-10 lg:p-12">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.28em] text-[#FFD100]/90 md:text-[11px]">
                QuickExit Media
              </p>
              <h1 className="mt-3 text-[1.7rem] font-black uppercase italic leading-[1.02] tracking-tight md:mt-4 md:text-5xl lg:text-[3.2rem]">
                Vinde mai repede cu clipuri care aduc cumpărători
              </h1>
              <p className="mt-4 max-w-xl text-sm font-medium leading-relaxed text-neutral-300 md:mt-5 md:text-base">
                Producție de vânzare: voce în română, hook, preț și CTA. Distribuim pe 6 canale și
                către audiența QuickExit. Pachete independente de checkout-ul de publicare.
              </p>
              <div className="mt-4 flex flex-wrap gap-2 md:mt-5">
                {["Voce RO", "Hook + preț", "6 canale", "Audiență QE"].map((chip) => (
                  <span
                    key={chip}
                    className="rounded-full border border-white/20 bg-white/5 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-[#FFD100]"
                  >
                    {chip}
                  </span>
                ))}
              </div>
              <div className="mt-6 flex flex-col gap-3 sm:flex-row md:mt-8">
                <a
                  href="#pachete"
                  className="inline-flex items-center justify-center rounded-2xl border-[3px] border-black bg-[#FFD100] px-6 py-3.5 text-center text-xs font-black uppercase tracking-widest text-black shadow-[6px_6px_0_0_#000] transition hover:brightness-105 md:py-4"
                >
                  Vezi pachetele
                </a>
                <a
                  href="#showcase"
                  className="inline-flex items-center justify-center rounded-2xl border-[3px] border-white bg-transparent px-6 py-3.5 text-center text-xs font-black uppercase tracking-widest text-white transition hover:bg-white hover:text-black md:py-4"
                >
                  Vezi clipurile
                </a>
              </div>
            </div>
            <div className="hidden justify-center md:flex md:justify-end">
              <div className="origin-center scale-[0.92] md:rotate-3 md:scale-100">
                <PhoneFrame
                  kind="imobiliare"
                  format="Imobiliare"
                  hook="Hook. Preț. CTA."
                  priceTag="9:16"
                  compact
                />
              </div>
            </div>
          </div>
        </header>

        <MediaPhoneShowcase />

        <section aria-labelledby="asset-selector-heading" className="scroll-mt-28">
          <h2
            id="asset-selector-heading"
            className="text-2xl font-black uppercase italic tracking-tighter text-black md:text-3xl"
          >
            Ce vinzi?
          </h2>
          <p className="mt-3 max-w-2xl text-sm font-medium text-neutral-600 md:text-base">
            Alege tipul de activ. Îți recomandăm pachetul potrivit și îl preselectăm în formular.
          </p>
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {MEDIA_SERVICE_ASSET_OPTIONS.map((option) => {
              const active = option.id === assetType;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => {
                    setAssetType(option.id);
                    setPackageOverride(null);
                  }}
                  className={`rounded-[1.5rem] border-[3px] border-black p-4 text-left shadow-[6px_6px_0_0_rgba(0,0,0,0.06)] transition ${
                    active ? "bg-black text-white shadow-[6px_6px_0_0_#FFD100]" : "bg-white text-black"
                  }`}
                >
                  <span className="block text-sm font-black uppercase italic tracking-tight">
                    {option.label}
                  </span>
                  <span
                    className={`mt-2 block text-xs font-medium ${
                      active ? "text-neutral-300" : "text-neutral-600"
                    }`}
                  >
                    {option.note}
                  </span>
                </button>
              );
            })}
          </div>
          <label className="mt-6 block max-w-sm">
            <span className="text-[11px] font-black uppercase tracking-widest text-neutral-500">
              Valoare estimată (€), opțional
            </span>
            <input
              type="number"
              min={0}
              inputMode="numeric"
              value={estimatedValue}
              onChange={(event) => {
                setEstimatedValue(event.target.value);
                setPackageOverride(null);
              }}
              placeholder="ex. 185000"
              className="mt-2 w-full rounded-2xl border-[3px] border-black bg-white px-4 py-3 text-sm font-bold text-black outline-none"
            />
          </label>
          {selectedNote ? (
            <p className="mt-3 text-xs font-medium text-neutral-600">{selectedNote}</p>
          ) : null}
        </section>

        <section id="pachete" aria-labelledby="packages-heading" className="scroll-mt-28">
          <h2
            id="packages-heading"
            className="text-2xl font-black uppercase italic tracking-tighter text-black md:text-3xl"
          >
            Pachete media
          </h2>
          <p className="mt-3 max-w-2xl text-sm font-medium leading-relaxed text-neutral-600 md:text-base">
            Pachete independente de checkout-ul de publicare. Alegi aici producția video; publicarea
            anunțului rămâne neschimbată.
          </p>
          <div className="mt-8 grid gap-4 lg:grid-cols-3 lg:gap-6">
            {MEDIA_SERVICE_PACKAGE_IDS.map((id) => {
              const item = MEDIA_SERVICE_PACKAGES[id];
              const recommendedHere = id === recommended;
              const popular = Boolean(item.popular);
              const dark = popular;
              return (
                <article
                  key={id}
                  className={`flex h-full flex-col rounded-[1.75rem] border-[3px] border-black p-5 md:p-7 ${
                      dark
                      ? "bg-black text-white shadow-[8px_8px_0_0_#FFD100]"
                      : recommendedHere
                        ? "bg-white text-black shadow-[8px_8px_0_0_#FFD100] ring-2 ring-[#FFD100]"
                        : "bg-white text-black shadow-[8px_8px_0_0_rgba(0,0,0,0.08)]"
                  }`}
                >
                  <div className="flex min-h-[1.75rem] flex-wrap gap-2">
                    {popular ? (
                      <span className="rounded-full bg-[#FFD100] px-3 py-1 text-[10px] font-black uppercase tracking-widest text-black">
                        Cel mai ales
                      </span>
                    ) : null}
                    {recommendedHere ? (
                      <span className="rounded-full bg-black px-3 py-1 text-[10px] font-black uppercase tracking-widest text-[#FFD100]">
                        Recomandat
                      </span>
                    ) : null}
                  </div>
                  <p
                    className={`mt-4 text-[11px] font-black uppercase tracking-[0.22em] ${
                      dark ? "text-[#FFD100]" : "text-neutral-500"
                    }`}
                  >
                    {item.name}
                  </p>
                  <p className={`mt-3 text-3xl font-black italic tracking-tight ${dark ? "text-[#FFD100]" : "text-black"}`}>
                    {item.priceLabel}
                  </p>
                  <p className={`mt-2 text-sm font-black ${dark ? "text-white" : "text-black"}`}>
                    {item.clipLabel}
                  </p>
                  {item.includedListingLabel ? (
                    <p className={`mt-2 text-xs font-black uppercase tracking-wide ${dark ? "text-[#FFD100]" : "text-black"}`}>
                      {item.includedListingLabel}
                      {item.includedListingReferenceRon
                        ? ` · referință standalone ${item.includedListingReferenceRon} RON`
                        : ""}
                    </p>
                  ) : null}
                  <p className={`mt-3 text-sm font-medium leading-relaxed ${dark ? "text-neutral-300" : "text-neutral-600"}`}>
                    {item.audience}
                  </p>
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {item.platforms.map((platform) => (
                      <span
                        key={platform}
                        className={`rounded-full px-2.5 py-1 text-[9px] font-black uppercase tracking-wide ${
                          dark ? "bg-white/10 text-white" : "bg-[#F7F4EC] text-neutral-800"
                        }`}
                      >
                        {platform}
                      </span>
                    ))}
                  </div>
                  <p className={`mt-2 text-[10px] font-medium ${dark ? "text-neutral-400" : "text-neutral-500"}`}>
                    TikTok, LinkedIn și X rămân opționale, în verificare. Fără conturi personale.
                  </p>
                  <ul className="mt-5 flex-1 space-y-2.5">
                    {item.includes.map((feature) => (
                      <li key={feature} className="flex gap-3 text-sm font-medium leading-relaxed">
                        <span
                          aria-hidden
                          className={`mt-1.5 inline-block h-2 w-2 shrink-0 rounded-full ${
                            dark ? "bg-[#FFD100]" : "bg-black"
                          }`}
                        />
                        <span className={dark ? "text-neutral-200" : "text-neutral-700"}>{feature}</span>
                      </li>
                    ))}
                  </ul>
                  <dl className={`mt-5 space-y-2 border-t pt-4 ${dark ? "border-white/15" : "border-black/10"}`}>
                    {MEDIA_SERVICE_SCOPE_LABELS.map((entry) => (
                      <div key={entry.key}>
                        <dt
                          className={`text-[10px] font-black uppercase tracking-widest ${
                            dark ? "text-[#FFD100]" : "text-neutral-500"
                          }`}
                        >
                          {entry.label}
                        </dt>
                        <dd className={`text-xs font-medium leading-relaxed ${dark ? "text-neutral-200" : "text-neutral-700"}`}>
                          {item.scope[entry.key]}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  <button
                    type="button"
                    onClick={() => {
                      setPackageOverride(id);
                      trackMediaServiceFunnelEvent(
                        "select_package",
                        { package_id: id, locale: "ro" },
                        { onceKey: id },
                      );
                      document.getElementById("formular")?.scrollIntoView({ behavior: "smooth" });
                    }}
                    className={`mt-6 inline-flex w-full items-center justify-center rounded-2xl border-[3px] px-5 py-3.5 text-center text-[11px] font-black uppercase tracking-widest transition ${
                      dark
                        ? "border-black bg-[#FFD100] text-black shadow-[4px_4px_0_0_#000] hover:brightness-105"
                        : "border-black bg-black text-[#FFD100] hover:bg-[#FFD100] hover:text-black"
                    }`}
                  >
                    {id === "custom" ? "Cere ofertă" : "Alege pachetul"}
                  </button>
                </article>
              );
            })}
          </div>
        </section>

        <section
          id="poze-telefon"
          aria-labelledby="phone-guide-heading"
          className="scroll-mt-28 rounded-[2rem] border-[3px] border-black bg-white p-6 shadow-[10px_10px_0_0_rgba(0,0,0,0.06)] md:p-10"
        >
          <p className="text-[10px] font-black uppercase tracking-[0.22em] text-neutral-500">
            Pentru Auto și orice activ
          </p>
          <h2
            id="phone-guide-heading"
            className="mt-2 text-2xl font-black uppercase italic tracking-tighter text-black md:text-3xl"
          >
            Nu ai filmări? Îți ajung pozele făcute cu telefonul
          </h2>
          <p className="mt-3 max-w-3xl text-sm font-medium leading-relaxed text-neutral-600 md:text-base">
            Trimite poze sau clipuri din telefon după ghidul de mai jos. Noi ne ocupăm de script,
            voce, editare și distribuție pe toate canalele.
          </p>
          <ol className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {MEDIA_SERVICE_SHOOTING_GUIDE.map((step, index) => (
              <li
                key={step.title}
                className="rounded-[1.25rem] border-[3px] border-black bg-[#F7F4EC] p-4"
              >
                <span className="text-2xl font-black italic leading-none text-[#FFD100]">
                  {index + 1}
                </span>
                <p className="mt-3 text-sm font-black uppercase italic tracking-tight text-black">
                  {step.title}
                </p>
                <p className="mt-2 text-xs font-medium leading-relaxed text-neutral-600">{step.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="cum-functioneaza" aria-labelledby="how-heading" className="scroll-mt-28">
          <h2
            id="how-heading"
            className="text-2xl font-black uppercase italic tracking-tighter text-black md:text-3xl"
          >
            Cum funcționează
          </h2>
          <ol className="mt-8 grid gap-4 md:grid-cols-3">
            {MEDIA_SERVICE_HOW_STEPS.map((step, index) => (
              <li
                key={step.title}
                className="rounded-[1.5rem] border-[3px] border-black bg-white p-5 shadow-[6px_6px_0_0_rgba(0,0,0,0.06)] md:p-6"
              >
                <span className="text-3xl font-black italic leading-none text-[#FFD100]">
                  {index + 1}
                </span>
                <p className="mt-3 text-sm font-black uppercase italic tracking-tight text-black">
                  {step.title}
                </p>
                <p className="mt-2 text-sm font-medium leading-relaxed text-neutral-600">{step.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="faq" aria-labelledby="faq-heading" className="scroll-mt-28">
          <h2
            id="faq-heading"
            className="text-2xl font-black uppercase italic tracking-tighter text-black md:text-3xl"
          >
            Întrebări frecvente
          </h2>
          <div className="mt-8 space-y-4">
            {MEDIA_SERVICE_FAQ.map((item) => (
              <details
                key={item.q}
                className="group rounded-2xl border-[3px] border-black bg-white px-5 py-4 open:shadow-[6px_6px_0_0_rgba(0,0,0,0.08)] md:px-6"
              >
                <summary className="cursor-pointer list-none text-sm font-black uppercase italic tracking-tight text-black marker:content-none [&::-webkit-details-marker]:hidden">
                  <span className="flex items-center justify-between gap-4">
                    {item.q}
                    <span className="text-[#FFD100] transition group-open:rotate-45">+</span>
                  </span>
                </summary>
                <p className="mt-3 text-sm font-medium leading-relaxed text-neutral-700">{item.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section
          id="formular"
          aria-labelledby="form-heading"
          className="scroll-mt-28 rounded-[2rem] border-[3px] border-black bg-white p-6 shadow-[10px_10px_0_0_rgba(0,0,0,0.06)] md:p-10"
        >
          <h2
            id="form-heading"
            className="text-2xl font-black uppercase italic tracking-tighter text-black md:text-3xl"
          >
            Trimite cererea
          </h2>
          <p className="mt-3 max-w-2xl text-sm font-medium text-neutral-600">
            Completează datele. Te contactăm în cel mult 24h. Plata online rămâne oprită până la
            activarea checkout-ului. Poți alege ordin de plată; producția începe numai după
            confirmarea încasării.
          </p>

          {success ? (
            <p
              role="status"
              className="mt-6 rounded-2xl border-[3px] border-black bg-[#F0FDF4] px-4 py-3 text-sm font-bold text-neutral-900"
            >
              {success}
            </p>
          ) : (
            <form onSubmit={onSubmit} noValidate className="mt-8 grid gap-4 md:grid-cols-2">
              <label className="block">
                <span className="text-[11px] font-black uppercase tracking-widest text-neutral-500">
                  Nume
                </span>
                <input
                  required
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  className="mt-2 w-full rounded-2xl border-[3px] border-black bg-[#F7F4EC] px-4 py-3 text-sm font-bold outline-none"
                />
              </label>
              <label className="block">
                <span className="text-[11px] font-black uppercase tracking-widest text-neutral-500">
                  Telefon (+40)
                </span>
                <input
                  required
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  placeholder="+40 7xx xxx xxx"
                  className="mt-2 w-full rounded-2xl border-[3px] border-black bg-[#F7F4EC] px-4 py-3 text-sm font-bold outline-none"
                />
              </label>
              <label className="flex items-center gap-3 md:col-span-2">
                <input
                  type="checkbox"
                  checked={whatsappSame}
                  onChange={(event) => setWhatsappSame(event.target.checked)}
                  className="h-4 w-4 accent-black"
                />
                <span className="text-sm font-bold">WhatsApp: același număr</span>
              </label>
              {!whatsappSame ? (
                <label className="block md:col-span-2">
                  <span className="text-[11px] font-black uppercase tracking-widest text-neutral-500">
                    WhatsApp (+40)
                  </span>
                  <input
                    required
                    value={whatsapp}
                    onChange={(event) => setWhatsapp(event.target.value)}
                    className="mt-2 w-full rounded-2xl border-[3px] border-black bg-[#F7F4EC] px-4 py-3 text-sm font-bold outline-none"
                  />
                </label>
              ) : null}
              <label className="block">
                <span className="text-[11px] font-black uppercase tracking-widest text-neutral-500">
                  Email (opțional)
                </span>
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className="mt-2 w-full rounded-2xl border-[3px] border-black bg-[#F7F4EC] px-4 py-3 text-sm font-bold outline-none"
                />
              </label>
              <label className="block">
                <span className="text-[11px] font-black uppercase tracking-widest text-neutral-500">
                  Pachet
                </span>
                <select
                  value={packageId}
                  onChange={(event) => {
                    setPackageOverride(event.target.value as MediaServicePackageId);
                  }}
                  className="mt-2 w-full rounded-2xl border-[3px] border-black bg-[#F7F4EC] px-4 py-3 text-sm font-bold outline-none"
                >
                  {MEDIA_SERVICE_PACKAGE_IDS.map((id) => (
                    <option key={id} value={id}>
                      {MEDIA_SERVICE_PACKAGES[id].name} — {MEDIA_SERVICE_PACKAGES[id].priceLabel}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-[11px] font-black uppercase tracking-widest text-neutral-500">
                  Tip activ
                </span>
                <select
                  value={assetType}
                  onChange={(event) => {
                    setAssetType(event.target.value as MediaServiceAssetType);
                    setPackageOverride(null);
                  }}
                  className="mt-2 w-full rounded-2xl border-[3px] border-black bg-[#F7F4EC] px-4 py-3 text-sm font-bold outline-none"
                >
                  {MEDIA_SERVICE_ASSET_OPTIONS.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-[11px] font-black uppercase tracking-widest text-neutral-500">
                  Valoare estimată (€)
                </span>
                <input
                  type="number"
                  min={0}
                  value={estimatedValue}
                  onChange={(event) => {
                    setEstimatedValue(event.target.value);
                    setPackageOverride(null);
                  }}
                  className="mt-2 w-full rounded-2xl border-[3px] border-black bg-[#F7F4EC] px-4 py-3 text-sm font-bold outline-none"
                />
              </label>
              <label className="flex items-center gap-3 md:col-span-2">
                <input
                  type="checkbox"
                  checked={manualFallback}
                  onChange={(event) => setManualFallback(event.target.checked)}
                  className="h-4 w-4 accent-black"
                />
                <span className="text-sm font-bold">Nu am link public — folosesc fallback-ul manual</span>
              </label>
              {manualFallback ? (
                <label className="block md:col-span-2">
                  <span className="text-[11px] font-black uppercase tracking-widest text-neutral-500">
                    Descriere activ (tip, locație, preț, ce filmăm)
                  </span>
                  <textarea
                    required
                    value={assetNotes}
                    onChange={(event) => setAssetNotes(event.target.value)}
                    rows={4}
                    className="mt-2 w-full rounded-2xl border-[3px] border-black bg-[#F7F4EC] px-4 py-3 text-sm font-bold outline-none"
                  />
                </label>
              ) : (
                <label className="block md:col-span-2">
                  <span className="text-[11px] font-black uppercase tracking-widest text-neutral-500">
                    Link anunț
                  </span>
                  <input
                    required
                    type="url"
                    value={listingUrl}
                    onChange={(event) => setListingUrlOverride(event.target.value)}
                    placeholder="https://www.quickexit.ro/ro/anunt/... sau imobiliare.ro / olx.ro / anuntul.ro"
                    className="mt-2 w-full rounded-2xl border-[3px] border-black bg-[#F7F4EC] px-4 py-3 text-sm font-bold outline-none"
                  />
                </label>
              )}
              <fieldset className="md:col-span-2">
                <legend className="text-[11px] font-black uppercase tracking-widest text-neutral-500">
                  Plată
                </legend>
                <label className="mt-2 flex items-center gap-3">
                  <input
                    type="radio"
                    name="paymentMethod"
                    checked={paymentMethod === "lead"}
                    onChange={() => setPaymentMethod("lead")}
                    className="h-4 w-4 accent-black"
                  />
                  <span className="text-sm font-bold">Cerere — vă contactăm pentru plată</span>
                </label>
                <label className="mt-2 flex items-center gap-3">
                  <input
                    type="radio"
                    name="paymentMethod"
                    checked={paymentMethod === "bank_transfer"}
                    onChange={() => setPaymentMethod("bank_transfer")}
                    className="h-4 w-4 accent-black"
                  />
                  <span className="text-sm font-bold">Ordin de plată (OP)</span>
                </label>
                {paymentMethod === "bank_transfer" ? (
                  <p className="mt-2 text-xs font-medium leading-relaxed text-neutral-600">
                    {MEDIA_SERVICE_BANK_TRANSFER.instructions} {MEDIA_SERVICE_BANK_TRANSFER.confirmation}
                  </p>
                ) : null}
              </fieldset>
              <label className="block md:col-span-2">
                <span className="text-[11px] font-black uppercase tracking-widest text-neutral-500">
                  Mesaj (opțional)
                </span>
                <textarea
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  rows={4}
                  className="mt-2 w-full rounded-2xl border-[3px] border-black bg-[#F7F4EC] px-4 py-3 text-sm font-bold outline-none"
                />
              </label>
              <label className="hidden" aria-hidden>
                Website
                <input
                  tabIndex={-1}
                  autoComplete="off"
                  value={website}
                  onChange={(event) => setWebsite(event.target.value)}
                />
              </label>
              <fieldset className="md:col-span-2">
                <legend className="text-[11px] font-black uppercase tracking-widest text-neutral-500">
                  Listare QuickExit inclusă
                </legend>
                <label className="mt-2 flex items-center gap-3">
                  <input
                    type="radio"
                    name="listingChoice"
                    checked={listingChoice === "authorize"}
                    onChange={() => setListingChoice("authorize")}
                    className="h-4 w-4 accent-black"
                  />
                  <span className="text-sm font-bold">Autorizez publicarea listării după confirmarea plății</span>
                </label>
                <label className="mt-2 flex items-center gap-3">
                  <input
                    type="radio"
                    name="listingChoice"
                    checked={listingChoice === "decline"}
                    onChange={() => setListingChoice("decline")}
                    className="h-4 w-4 accent-black"
                  />
                  <span className="text-sm font-bold">Refuz listarea inclusă</span>
                </label>
              </fieldset>
              <label className="flex items-start gap-3 md:col-span-2">
                <input
                  type="checkbox"
                  required
                  checked={gdpr}
                  onChange={(event) => setGdpr(event.target.checked)}
                  className="mt-1 h-4 w-4 accent-black"
                />
                <span className="text-sm font-medium leading-relaxed text-neutral-700">
                  Sunt de acord cu prelucrarea datelor conform{" "}
                  <Link href="/confidentialitate" className="font-black underline">
                    politicii de confidențialitate
                  </Link>
                  .
                </span>
              </label>
              {error ? (
                <p role="alert" className="text-sm font-bold text-red-700 md:col-span-2">
                  {error}
                </p>
              ) : null}
              <div className="flex flex-col gap-3 md:col-span-2 sm:flex-row">
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex flex-1 items-center justify-center rounded-2xl border-[3px] border-black bg-[#FFD100] px-6 py-4 text-xs font-black uppercase tracking-widest text-black shadow-[6px_6px_0_0_#000] disabled:opacity-60"
                >
                  {ctaKind === "quote" ? "Cere ofertă" : "Comandă pachetul"}
                </button>
                {ctaKind === "order" ? (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void submit("quote")}
                    className="inline-flex flex-1 items-center justify-center rounded-2xl border-[3px] border-black bg-black px-6 py-4 text-xs font-black uppercase tracking-widest text-[#FFD100] disabled:opacity-60"
                  >
                    Cere ofertă
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void submit("order")}
                    className="inline-flex flex-1 items-center justify-center rounded-2xl border-[3px] border-black bg-black px-6 py-4 text-xs font-black uppercase tracking-widest text-[#FFD100] disabled:opacity-60"
                  >
                    Comandă pachetul
                  </button>
                )}
              </div>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
