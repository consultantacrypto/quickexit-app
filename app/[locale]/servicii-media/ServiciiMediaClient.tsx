"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Link } from "@/src/i18n/navigation";
import {
  MEDIA_SERVICE_ASSET_OPTIONS,
  MEDIA_SERVICE_FAQ,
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
import Image from "next/image";
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, CircleCheck } from "lucide-react";
import { useConsent } from "@/app/components/ConsentProvider";
import {
  Categories, CampaignExamples, examples, Player, PlayIcon, type Category, type Example,
} from "./CampaignExamples";
import ListingConfirmation from "./ListingConfirmation";
import s from "./media.module.css";

const LISTING_ID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type Props = {
  initialListingId?: string;
};

function listingPrefillUrl(listingId: string): string {
  if (typeof window === "undefined") return "";
  return `${window.location.origin}/ro/anunt/${listingId}`;
}

const steps = [
  "Ce vrei să promovezi?",
  "Trimite anunțul sau materialele.",
  "Alege campania.",
  "Date de contact și confirmare.",
];

function Pricing({ select }: { select: (id: MediaServicePackageId) => void }) {
  return (
    <section id="pachete" className={`${s.wrap} ${s.pricing}`}>
      <h2>Alege campania potrivită pentru tine.</h2>
      <p>Primești toate clipurile în format MP4 și le poți publica pe canalele tale. În documentul de consultanță îți recomandăm ce să evidențiezi, cum să descrii oferta și în ce ordine să publici clipurile.</p>
      <div className={s.plans}>
        {(["esential", "accelerare"] as const).map((id) => {
          const item = MEDIA_SERVICE_PACKAGES[id];
          const premium = id === "accelerare";
          const benefits = [
            ...item.includes.slice(0, 3),
            item.scope.organicPublications,
            `Campanie de ${item.scope.campaignDuration}`,
            item.scope.revisionRounds,
            premium ? item.includedListingLabel?.replace("inclusă", "validată inclusă") : item.includedListingLabel,
            ...(premium ? ["Raport de performanță după campanie"] : []),
          ];
          return (
            <article key={id} className={premium ? s.premium : undefined}>
              <h3>{item.name}</h3>
              <strong>{item.priceLabel}</strong>
              <ul>
                {benefits.map((feature) => <li key={feature}><Check size={18} aria-hidden />{feature}</li>)}
              </ul>
              <button type="button" className={s.primary} data-package={id} onClick={() => select(id)}>
                Alege pachetul {item.name} <ArrowUpRight aria-hidden size={19} />
              </button>
              <details>
                <summary>Toate condițiile</summary>
                <dl>
                  {MEDIA_SERVICE_SCOPE_LABELS.map(({ key, label }) => (
                    <div key={key}><dt>{label}</dt><dd>{item.scope[key]}</dd></div>
                  ))}
                </dl>
              </details>
            </article>
          );
        })}
      </div>
      <div className={s.turnaround}>
        <h3>Producție în maximum 24 de ore</h3>
        <p>Livrăm fișierele MP4 și planul de promovare în acest termen în zilele cu cel mult 5 comenzi plătite. Cele 24 de ore încep după confirmarea plății, primirea tuturor materialelor și confirmarea opțiunii de listare sau de renunțare. La volume mai mari confirmăm separat termenul.
          Campania începe separat, iar raportul Accelerare se livrează după colectarea datelor de campanie.</p>
      </div>
      <aside className={s.custom}>
        <div>
          <h3>{MEDIA_SERVICE_PACKAGES.custom.name} · {MEDIA_SERVICE_PACKAGES.custom.priceLabel}</h3>
          <p>Dezvoltatori, dealeri și agenții. Stabilim împreună câte proprietăți sau mașini promovăm, ce filmăm și când publicăm.</p>
        </div>
        <button type="button" className={s.textLink} data-package="custom" onClick={() => select("custom")}>
          Cere o ofertă <ArrowUpRight aria-hidden size={20} />
        </button>
      </aside>
    </section>
  );
}

const photoGuides = {
  auto: {
    title: "Auto",
    alt: "Mașina întreagă pe fundal simplu și habitaclul curat, comparate cu o încadrare tăiată, o parcare aglomerată și un interior dezordonat.",
    shots: [
      "Exterior · 6 cadre. Fotografiază mașina din față, din spate, din ambele profiluri și din două unghiuri de 45°. Lasă spațiu în jurul roților și barelor.",
      "Interior · 4 cadre. Arată bordul, scaunele, consola și bancheta. Verifică să nu se vadă adrese sau contacte pe ecran.",
      "Detalii · 4 cadre. Alege farul, stopul, janta și o dotare distinctivă. Fotografiază separat eventualele defecte.",
    ],
  },
  imobiliare: {
    title: "Imobiliare",
    alt: "Pereți verticali, dormitor luminos și blat liber, comparate cu o imagine înclinată, o cameră întunecată și o bucătărie aglomerată.",
    shots: [
      "Exterior · 3 cadre. Surprinde fațada, intrarea și împrejurimile. Pentru apartament poți include priveliștea.",
      "Interior · 9 cadre. Fă trei fotografii în living și câte două în bucătărie, dormitor și baie. Ține telefonul drept, la piept, și schimbă colțul camerei.",
      "Spații și detalii · 6 cadre. Alege trei unghiuri ale terasei, grădinii sau balconului și trei finisaje distinctive. Adaptează lista la spațiile existente.",
    ],
  },
} as const;

function PhotoGuide({ kind }: { kind: keyof typeof photoGuides }) {
  const guide = photoGuides[kind];
  const src = `/servicii-media/ghid-${kind}.png`;
  return (
    <details className={s.photoGuide} data-guide={kind}>
      <summary>Ghid foto · {guide.title}</summary>
      <p>Șterge lentila și folosește camera principală la 1×, în lumină naturală. Repetă cadrele importante cu telefonul vertical, apoi orizontal. Lasă loc pentru decupajul video 9:16.</p>
      <Image src={src} width={1024} height={1536} alt={guide.alt} sizes="(max-width: 760px) 90vw, 560px" loading="lazy" />
      <a href={src} download>Descarcă ghidul {guide.title} (PNG)</a>
      <ul>{guide.shots.map((shot) => <li key={shot}>{shot}</li>)}</ul>
      <p>Numărul de cadre este orientativ. Trimite originalele la rezoluție maximă, fără filtre, text sau date personale. Verifică să ai acordul pentru utilizarea lor.</p>
    </details>
  );
}

function Questions() {
  return (
    <section id="faq" className={`${s.wrap} ${s.questions}`}>
      <h2>Întrebări frecvente</h2>
      <div>
        {MEDIA_SERVICE_FAQ.map(({ q, a }) => (
          <details key={q}>
            <summary>{q}</summary>
            <p>{a.replace("Bifează fallback-ul manual", "Bifează „Nu am un link public”")}</p>
          </details>
        ))}
        <PhotoGuide kind="imobiliare" />
        <PhotoGuide kind="auto" />
        <details id="poze-telefon">
          <summary>Cum pregătesc materialele cu telefonul?</summary>
          {MEDIA_SERVICE_SHOOTING_GUIDE.map(({ title, body }) => (
            <p key={title}><b>{title}.</b> {body}</p>
          ))}
        </details>
      </div>
    </section>
  );
}

function MobileAction() {
  const { preferences, bannerVisible, preferencesOpen } = useConsent();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const hero = document.getElementById("hero")!;
    const form = document.getElementById("formular")!;
    const observer = new IntersectionObserver(() => {
      setVisible(hero.getBoundingClientRect().bottom <= 0 && form.getBoundingClientRect().top >= window.innerHeight);
    });
    observer.observe(hero);
    observer.observe(form);
    return () => observer.disconnect();
  }, []);

  return (
    <div className={s.mobileAction}>
      {visible && preferences && !bannerVisible && !preferencesOpen && (
        <a data-sticky href="#formular">Cere o ofertă <ArrowUpRight aria-hidden size={17} /></a>
      )}
    </div>
  );
}

export default function ServiciiMediaClient({ initialListingId = "" }: Props) {
  const searchParams = useSearchParams();
  const listingFromQuery = (searchParams.get("listing") || initialListingId).trim();
  const listingId = LISTING_ID_RE.test(listingFromQuery) ? listingFromQuery : "";

  const [category, setCategory] = useState<Category>("Imobiliare");
  const [selected, setSelected] = useState(0);
  const [playing, setPlaying] = useState<Example | null>(null);
  const current = examples[category][selected];
  const background = category === "Auto" ? "auto" : "villa";
  const [step, setStep] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const [chosenAsset, setAssetType] = useState<MediaServiceAssetType | null>(null);
  const assetType = chosenAsset ?? (category === "Auto" ? "auto" : "apartament");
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
  const [freshClaim, setFreshClaim] = useState(false);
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

  useEffect(() => {
    function openManual() {
      if (location.hash === "#fallback-manual") {
        setManualFallback(true);
        setStep(1);
        document.getElementById("formular")?.scrollIntoView();
      }
    }
    openManual();
    window.addEventListener("hashchange", openManual);
    return () => window.removeEventListener("hashchange", openManual);
  }, []);

  function selectCategory(next: Category) {
    setCategory(next);
    setSelected(0);
  }

  function selectPackage(id: MediaServicePackageId) {
    setPackageOverride(id);
    trackMediaServiceFunnelEvent("select_package", { package_id: id, locale: "ro" }, { onceKey: id });
  }

  function goTo(next: number) {
    setStep(next);
    setError(null);
    requestAnimationFrame(() => {
      heading.current?.focus({ preventScroll: true });
      heading.current?.scrollIntoView({ block: "start" });
    });
  }

  const validateClient = (): string | null => {
    if (step === 0) {
      return estimatedValue && (!Number.isFinite(Number(estimatedValue)) || Number(estimatedValue) < 0)
        ? "Introdu o valoare pozitivă în euro." : null;
    }
    if (step === 2) return listingChoice ? null : "Alege dacă vrei listarea QuickExit inclusă sau o refuzi.";
    if (step === 3) {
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
    }
    if (manualFallback) {
      if (assetNotes.trim().length < 20) {
        return "Descrie activul în cel puțin 20 de caractere.";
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
    if (step === 1) return null;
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
        setFreshClaim(true);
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
      requestAnimationFrame(() => document.getElementById("cerere-trimisa")?.focus());
    } catch {
      setError("Cererea nu a putut fi trimisă. Încearcă din nou.");
    } finally {
      setSubmitting(false);
    }
  };

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    if (step === 3) {
      void submit(ctaKind);
      return;
    }
    const issue = validateClient();
    if (issue) return setError(issue);
    if (step === 0) setAssetType(assetType);
    goTo(step + 1);
  }

  return (
    <div className={s.page}>
      <section id="hero" className={s.hero}>
        <picture key={background}>
          <source media="(max-width: 700px)" srcSet={`/servicii-media/hero-${background}-mobile.webp`} />
          <Image unoptimized fetchPriority="high" loading="eager" fill
            src={`/servicii-media/hero-${background}.webp`} alt="" />
        </picture>
        <div className={`${s.wrap} grid md:grid-cols-[1.15fr_0.85fr]`}>
          <div className={s.intro}>
            <Categories category={category} select={selectCategory} />
            <h1>Tu trimiți pozele.<br /> Noi facem campania.</h1>
            <p>Primești videoclipuri pentru canalele tale, promovare pe QuickExit și listare inclusă până la 60 de zile.</p>
            <div className={s.actions}>
              <a className={s.primary} href="#pachete">Vezi pachetele</a>
              <button type="button" onClick={() => setPlaying(current)}><PlayIcon /> Vezi un exemplu</button>
            </div>
          </div>
          <div className={s.index} aria-hidden data-auto={category === "Auto"}>
            <span /> {category === "Auto" ? "02" : "01"} / 02
          </div>
        </div>
      </section>
      <MobileAction />
      <CampaignExamples category={category} select={selectCategory} current={current}
        choose={setSelected} play={setPlaying} />
      {playing && <Player item={playing} close={() => setPlaying(null)} />}
      <Pricing select={(id) => {
        selectPackage(id);
        document.getElementById("formular")?.scrollIntoView();
        heading.current?.focus({ preventScroll: true });
      }} />
      <Questions />

      <section id="formular" className={`${s.contact} pb-28`}>
        <div className={s.wrap}>
          <div>
            <h2>Hai să vedem ce putem crea pentru tine.</h2>
            <p>Completezi cererea, iar noi te contactăm în cel mult 24 de ore.</p>
            {(!success || freshClaim) &&
              <ListingConfirmation key={success || "existing"} preferred={success ? listingChoice : ""} />}
          </div>
          {success ? (
            <div data-success id="cerere-trimisa" tabIndex={-1} role="status" className={s.success}>
              <CircleCheck size={42} aria-hidden />
              <h3>Cerere trimisă</h3>
              <p>{success}</p>
              {paymentMethod === "bank_transfer" && <p>{MEDIA_SERVICE_BANK_TRANSFER.instructions}</p>}
            </div>
          ) : (
            <form noValidate onSubmit={onSubmit} aria-labelledby="form-step" className={s.form}
              onChange={() => setError(null)} aria-busy={submitting}>
              <div className={s.progress}>
                <span>Pasul {step + 1} din 4</span>
                {steps.map((label, index) => <i key={label} data-active={index <= step} />)}
              </div>
              <h3 ref={heading} id="form-step" tabIndex={-1}>{steps[step]}</h3>
              <fieldset disabled={submitting} key={step}>
                {step === 0 && <>
                  <div className={s.assetOptions} role="group" aria-label="Tip activ">
                    {MEDIA_SERVICE_ASSET_OPTIONS.map(({ id, label }) => (
                      <button key={id} type="button" data-asset={id} aria-pressed={id === assetType}
                        onClick={() => setAssetType(id)}>{label}</button>
                    ))}
                  </div>
                  <label>Valoare estimată în euro (opțional)
                    <input type="number" min={0} step="any" inputMode="decimal" name="estimatedValue"
                      placeholder="De exemplu, 185000" value={estimatedValue}
                      onChange={(e) => setEstimatedValue(e.target.value)} />
                  </label>
                  <p>{selectedNote}</p>
                </>}
                {step === 1 && <>
                  <PhotoGuide kind={assetType === "auto" ? "auto" : "imobiliare"} />
                  <label className={s.check} id="fallback-manual">
                    <input type="checkbox" name="manualFallback" checked={manualFallback}
                      onChange={(e) => setManualFallback(e.target.checked)} />
                    Nu am un link public
                  </label>
                  {manualFallback ? (
                    <>
                      <label>Descriere (cel puțin 20 de caractere)
                        <textarea name="assetNotes" rows={4} value={assetNotes} required maxLength={2000}
                          onChange={(e) => setAssetNotes(e.target.value)}
                          placeholder="Ce vinzi, unde se află, prețul și ce ai vrea să arătăm în clip" />
                      </label>
                      <p>Te contactăm pentru a prelua fotografiile și clipurile de pe telefon.</p>
                    </>
                  ) : (
                    <>
                      <label>Link către anunț
                        <input required type="url" name="listingUrl" value={listingUrl} placeholder="https://…"
                          onChange={(e) => setListingUrlOverride(e.target.value)} />
                      </label>
                      <p>Poți folosi QuickExit, imobiliare.ro, OLX sau alt site public.</p>
                    </>
                  )}
                </>}
                {step === 2 && <>
                  <div className={`${s.packageOptions} grid lg:grid-cols-3`} role="group" aria-label="Pachet">
                    {MEDIA_SERVICE_PACKAGE_IDS.map((id) => (
                      <button key={id} type="button" data-package={id} aria-pressed={packageId === id}
                        onClick={() => selectPackage(id)}>
                        {MEDIA_SERVICE_PACKAGES[id].name}<span>{MEDIA_SERVICE_PACKAGES[id].priceLabel}</span>
                      </button>
                    ))}
                  </div>
                  <p>Recomandarea noastră pentru tine este {MEDIA_SERVICE_PACKAGES[recommended].name}.</p>
                  <fieldset>
                    <legend>Listare QuickExit</legend>
                    <label className={s.check}>
                      <input required type="radio" name="listingChoice" value="authorize"
                        checked={listingChoice === "authorize"} onChange={() => setListingChoice("authorize")} />
                      Doresc publicarea anunțului pe QuickExit
                    </label>
                    <label className={s.check}>
                      <input required type="radio" name="listingChoice" value="decline"
                        checked={listingChoice === "decline"} onChange={() => setListingChoice("decline")} />
                      Refuz listarea inclusă
                    </label>
                    <p>{packageId === "custom" ? "Condițiile se stabilesc în ofertă." :
                      "Confirmi autorizarea sau refuzul aici, după verificarea plății."}</p>
                  </fieldset>
                  <fieldset>
                    <legend>Plată</legend>
                    <label className={s.check}>
                      <input type="radio" name="paymentMethod" value="lead"
                        checked={paymentMethod === "lead"} onChange={() => setPaymentMethod("lead")} />
                      Discutăm detaliile la telefon
                    </label>
                    <label className={s.check}>
                      <input type="radio" name="paymentMethod" value="bank_transfer"
                        checked={paymentMethod === "bank_transfer"} onChange={() => setPaymentMethod("bank_transfer")} />
                      Ordin de plată (OP)
                    </label>
                    {paymentMethod === "bank_transfer" && (
                      <p>{MEDIA_SERVICE_BANK_TRANSFER.instructions} {MEDIA_SERVICE_BANK_TRANSFER.confirmation}</p>
                    )}
                  </fieldset>
                </>}
                {step === 3 && <>
                  <p>{MEDIA_SERVICE_PACKAGES[packageId].name} · {MEDIA_SERVICE_PACKAGES[packageId].priceLabel}
                    {" · "}{paymentMethod === "bank_transfer" ? "Ordin de plată" : "Contact telefonic"}</p>
                  <div className={s.row}>
                    <label>Nume
                      <input name="name" autoComplete="name" required maxLength={120} value={name}
                        onChange={(e) => setName(e.target.value)} />
                    </label>
                    <label>Telefon (+40)
                      <input type="tel" name="phone" autoComplete="tel" required placeholder="+40 7xx xxx xxx"
                        value={phone} onChange={(e) => setPhone(e.target.value)} />
                    </label>
                  </div>
                  <label className={s.check}>
                    <input type="checkbox" name="whatsappSame" checked={whatsappSame}
                      onChange={(e) => setWhatsappSame(e.target.checked)} />
                    Folosesc același număr pentru WhatsApp
                  </label>
                  {!whatsappSame && <label>WhatsApp (+40)
                    <input type="tel" name="whatsapp" required value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} />
                  </label>}
                  <label>Email (opțional)
                    <input name="email" type="email" autoComplete="email" maxLength={160} value={email}
                      onChange={(e) => setEmail(e.target.value)} />
                  </label>
                  <label>Mesaj (opțional)
                    <textarea name="message" rows={2} maxLength={2000} value={message} onChange={(e) => setMessage(e.target.value)} />
                  </label>
                  <label hidden>Website
                    <input tabIndex={-1} autoComplete="off" name="website" value={website} onChange={(e) => setWebsite(e.target.value)} />
                  </label>
                  <label className={s.check}>
                    <input name="gdpr" type="checkbox" required checked={gdpr} onChange={(e) => setGdpr(e.target.checked)} />
                    <span>Sunt de acord cu prelucrarea datelor conform{" "}
                      <Link href="/confidentialitate" target="_blank" rel="noopener">politicii de confidențialitate</Link>.
                    </span>
                  </label>
                </>}
              </fieldset>
              {error && <p role="alert">{error}</p>}
              <div className={s.navigation}>
                {step > 0 && (
                  <button type="button" disabled={submitting} onClick={() => goTo(step - 1)}>
                    <ArrowLeft size={17} aria-hidden /> Înapoi
                  </button>
                )}
                <button className={s.primary} type="submit" disabled={submitting}>
                  {submitting ? "Se trimite…" : step < 3 ? "Continuă" : ctaKind === "quote" ? "Cere ofertă" : "Comandă pachetul"}
                  <ArrowRight aria-hidden size={18} />
                </button>
              </div>
              {step === 3 && ctaKind === "order" && (
                <button className={s.textLink} type="button" disabled={submitting} onClick={() => void submit("quote")}>
                  Cere ofertă
                </button>
              )}
            </form>
          )}
        </div>
      </section>
    </div>
  );
}
