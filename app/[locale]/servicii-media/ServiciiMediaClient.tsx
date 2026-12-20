"use client";

import { FormEvent, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Link } from "@/src/i18n/navigation";
import {
  MEDIA_SERVICE_ASSET_OPTIONS,
  MEDIA_SERVICE_FAQ,
  MEDIA_SERVICE_HOW_STEPS,
  MEDIA_SERVICE_PACKAGE_IDS,
  MEDIA_SERVICE_PACKAGES,
  mediaServicePackageCta,
  recommendMediaServicePackage,
  type MediaServiceAssetType,
  type MediaServicePackageId,
} from "@/lib/media-packages";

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
    try {
      const parsed = new URL(listingUrl);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
        return "Introdu un link valid către anunț.";
      }
    } catch {
      return "Introdu un link valid către anunț.";
    }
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
          listingUrl,
          listingId: listingId || undefined,
          message,
          gdprConsent: gdpr,
          intent,
          website,
          utmSource: searchParams.get("utm_source"),
          utmMedium: searchParams.get("utm_medium"),
          utmCampaign: searchParams.get("utm_campaign"),
          utmContent: searchParams.get("utm_content"),
          utmTerm: searchParams.get("utm_term"),
        }),
      });

      const data = (await response.json().catch(() => null)) as {
        success?: boolean;
        error?: string;
        message?: string;
        checkoutUrl?: string;
      } | null;

      if (!response.ok || !data?.success) {
        setError(data?.error || "Cererea nu a putut fi trimisă. Încearcă din nou.");
        return;
      }

      if (data.checkoutUrl) {
        window.location.href = data.checkoutUrl;
        return;
      }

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
    <div className="min-h-screen bg-[#F7F4EC] px-4 pb-28 pt-20 font-sans text-neutral-900 antialiased selection:bg-[#FFD100]/40 md:px-8">
      <div className="mx-auto max-w-7xl space-y-14 md:space-y-20">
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

        <header className="rounded-[2rem] border-[3px] border-black bg-black p-8 text-white shadow-[10px_10px_0_0_#FFD100] md:p-12 lg:p-14">
          <div className="mx-auto max-w-3xl text-center">
            <p className="text-[10px] font-bold uppercase tracking-[0.28em] text-[#FFD100]/90 md:text-[11px]">
              QuickExit
            </p>
            <h1 className="mt-5 text-3xl font-black uppercase italic leading-[1.05] tracking-tight md:text-5xl lg:text-[3.35rem]">
              Vinde mai repede cu clipuri care aduc cumpărători
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-sm font-medium leading-relaxed text-neutral-300 md:text-base">
              Pachete media pentru anunțuri Auto, Apartament, Vilă și portofoliu. Preț la vedere
              pentru Esențial și Accelerare; Custom, la cerere.
            </p>
          </div>
          <div className="mx-auto mt-10 flex max-w-xl flex-col gap-3 sm:flex-row sm:justify-center sm:gap-4">
            <a
              href="#pachete"
              className="inline-flex flex-1 items-center justify-center rounded-2xl border-[3px] border-black bg-[#FFD100] px-6 py-4 text-center text-xs font-black uppercase tracking-widest text-black shadow-[6px_6px_0_0_#000] transition hover:brightness-105 sm:flex-initial"
            >
              Vezi pachetele
            </a>
            <a
              href="#formular"
              className="inline-flex flex-1 items-center justify-center rounded-2xl border-[3px] border-white bg-transparent px-6 py-4 text-center text-xs font-black uppercase tracking-widest text-white transition hover:bg-white hover:text-black sm:flex-initial"
            >
              Trimite cererea
            </a>
          </div>
        </header>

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
            Pachete
          </h2>
          <div className="mt-8 grid gap-5 lg:grid-cols-3 lg:gap-6">
            {MEDIA_SERVICE_PACKAGE_IDS.map((id) => {
              const item = MEDIA_SERVICE_PACKAGES[id];
              const featured = id === recommended;
              return (
                <article
                  key={id}
                  className={`flex h-full flex-col rounded-[2rem] border-[3px] border-black p-6 shadow-[8px_8px_0_0_rgba(0,0,0,0.08)] md:p-8 ${
                    featured ? "bg-black text-white shadow-[8px_8px_0_0_#FFD100]" : "bg-white text-black"
                  }`}
                >
                  <p
                    className={`mb-3 inline-flex min-h-[1.5rem] w-fit rounded-full px-3 py-1 text-[10px] font-black uppercase tracking-widest ${
                      featured ? "bg-[#FFD100] text-black" : "invisible"
                    }`}
                  >
                    Recomandat pentru tine
                  </p>
                  <p
                    className={`text-[10px] font-black uppercase tracking-[0.22em] ${
                      featured ? "text-[#FFD100]" : "text-neutral-500"
                    }`}
                  >
                    {item.name}
                  </p>
                  <p
                    className={`mt-3 min-h-[3.25rem] text-sm font-medium leading-relaxed ${
                      featured ? "text-neutral-300" : "text-neutral-600"
                    }`}
                  >
                    {item.audience}
                  </p>
                  <p
                    className={`mt-6 text-2xl font-black italic tracking-tight ${
                      featured ? "text-[#FFD100]" : "text-black"
                    }`}
                  >
                    {item.priceLabel}
                  </p>
                  <ul className="mt-6 flex-1 space-y-3">
                    {item.includes.map((feature) => (
                      <li key={feature} className="flex gap-3 text-sm font-medium leading-relaxed">
                        <span
                          aria-hidden
                          className={`mt-1 inline-block h-2 w-2 shrink-0 rounded-full ${
                            featured ? "bg-[#FFD100]" : "bg-black"
                          }`}
                        />
                        <span className={featured ? "text-neutral-200" : "text-neutral-700"}>
                          {feature}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    onClick={() => {
                      setPackageOverride(id);
                      document.getElementById("formular")?.scrollIntoView({ behavior: "smooth" });
                    }}
                    className={`mt-8 inline-flex items-center justify-center rounded-2xl border-[3px] px-5 py-3.5 text-center text-[11px] font-black uppercase tracking-widest transition ${
                      featured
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
            activarea checkout-ului.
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
