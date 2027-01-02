"use client";

import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import { useTranslations, useLocale } from "next-intl";
import { Link, useRouter } from "@/src/i18n/navigation";
import { Calendar, MessagesSquare, Loader2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import AuthModal from "@/app/components/AuthModal";
import AdCard from "@/app/components/AdCard";
import ListingMedia from "@/app/components/ListingMedia";
import SocialPromoPromise from "@/app/components/SocialPromoPromise";
import { formatCryptoAssetList, listingAcceptsCrypto, readListingCryptoPayment } from "@/lib/cryptoPayment";
import { normalizeSaleType } from "@/utils/normalizeSaleType";
import { parseListingOfferCount } from "@/utils/auctionListingUi";
import { buildSocialShareKit } from "@/lib/socialShare";
import { trackEvent } from "@/lib/analytics";
import { trackWhatsAppClickGa4 } from "@/lib/whatsappClickEvent";
import { trackFunnelEvent } from "@/lib/funnelAnalytics";
import {
  trackListingViewed,
  trackOfferOpened,
  trackOfferSubmitted,
  trackWhatsAppClick,
} from "@/lib/amplitude";
import { resolveOfferSubmitAttribution, resolveViewingAttribution } from "@/lib/offerAttribution";
import { reportListingTrafficClick, reportListingTrafficLead } from "@/lib/listingTrafficClient";
import { readOrCreateVisitSessionId } from "@/lib/listingTrafficSession";
import { isListingOfferDeepLink } from "@/lib/offerDeepLink";
import { insertListingOfferRow } from "@/lib/listingOfferInsert";
import { categoryLabelToTrackingKey } from "@/lib/evaluationTracking";
import { canonicalListingImageSrc } from "@/lib/listingMedia";
import { listingShowsSocialPromo } from "@/lib/socialPromoPromise";
import {
  formatEurAmount,
  formatMemberSince,
  getNumberLocale,
} from "@/lib/i18n/format";
import { getListingKeyFacts } from "@/lib/listingKeyFacts";
import { getListingCtaMode, isOfferFirstListingCta } from "@/lib/listingCta";
import {
  adCardPricingProps,
  hasPublicMarketComparison,
  isValidPrice,
  publicAskedPrice,
  publicListingPriceAdvantage,
} from "@/lib/listingPrice";
import { listingLocationLabelFromUnknown } from "@/lib/listingLocation";
import { readVerifiedQe } from "@/lib/verifiedQe";
import VerifiedQeBadge from "@/app/components/VerifiedQeBadge";
import { getPricingMode } from "@/lib/pricingMode";
import { resolveListingField } from "@/lib/i18n/listingContent";
import { normalizeListingDescription } from "@/lib/listingDescription";
import type {
  ListingSellerContext,
  PublicListingRow,
} from "@/lib/listingSeo";
import { type ListingModalId } from "./listingModalShared";
import {
  getFutureMobilityDetails,
  isFutureMobilityOrderLike,
  type FutureMobilityBadgeId,
} from "@/lib/futureMobility";
import FutureMobilitySections, {
  FutureMobilityAvailabilityLine,
  FutureMobilityBadgePills,
  FutureMobilityDealerCard,
  FutureMobilityVideoSection,
} from "./FutureMobilitySections";
import ListingKeyFactsStrip from "./ListingKeyFactsStrip";
import ListingPriceAdvantage from "./ListingPriceAdvantage";
import ListingTrustSnapshot from "./ListingTrustSnapshot";
import SellerAboutCard from "./SellerAboutCard";
import {
  resolvePublicSellerDisplayName,
  resolveSellerActiveListingCount,
} from "@/lib/sellerPublicProfile";
import { isPremiumSellerListing } from "@/lib/listingPremium";
import {
  getFinancingVehiclePrice,
  isFinancingCalculatorEnabled,
} from "@/lib/listingFinancing";
import { financingConfig } from "@/lib/financingConfig";
import { isCatalogOffer } from "@/lib/listingInventory";
import { isListingMobileCtaEligible } from "@/lib/listingWhatsApp";
import PremiumSellerCard from "./PremiumSellerCard";
import StickyContactBar from "./StickyContactBar";
import ViewingRequestModal, { type ViewingSlotValue } from "./ViewingRequestModal";
import {
  bucharestISODate,
  listingCategoryIsAuto,
  slotForPreferredDate,
} from "@/lib/viewingSchedule";

const ListingModals = dynamic(() => import("./ListingModals"), {
  ssr: false,
  loading: () => null,
});

const FinancingCalculatorModal = dynamic(() => import("./FinancingCalculatorModal"), {
  ssr: false,
  loading: () => null,
});

type DetailFormat = "plain" | "mp" | "km" | "eur" | "tva_boolean";

type DetailDef = {
  keys: readonly string[];
  labelKey: string;
  format: DetailFormat;
};

const DETAILS_BY_CATEGORY: Record<string, readonly DetailDef[]> = {
  "Auto & Moto": [
    { keys: ["vehicle_year", "year"], labelKey: "year", format: "plain" },
    { keys: ["vehicle_km", "km", "kilometers"], labelKey: "mileage", format: "km" },
    { keys: ["transmission"], labelKey: "transmission", format: "plain" },
    { keys: ["fuel"], labelKey: "fuel", format: "plain" },
    { keys: ["bodyType", "body_type"], labelKey: "bodyType", format: "plain" },
    { keys: ["drivetrain", "traction"], labelKey: "drivetrain", format: "plain" },
    { keys: ["accident_status", "accidents"], labelKey: "accidentHistory", format: "plain" },
    { keys: ["location"], labelKey: "location", format: "plain" },
  ],
  Imobiliare: [
    { keys: ["propType", "property_type", "tip_proprietate"], labelKey: "propertyType", format: "plain" },
    { keys: ["location", "locatie", "zona"], labelKey: "location", format: "plain" },
    { keys: ["surface", "suprafata"], labelKey: "surface", format: "mp" },
    { keys: ["landSurface", "land_surface"], labelKey: "landSurface", format: "mp" },
    { keys: ["rooms", "camere"], labelKey: "rooms", format: "plain" },
    { keys: ["buildYear", "build_year", "an_constructie"], labelKey: "buildYear", format: "plain" },
    { keys: ["parking", "parcaj"], labelKey: "parking", format: "plain" },
    { keys: ["tva"], labelKey: "vat", format: "tva_boolean" },
  ],
  "Lux & Ceasuri": [
    { keys: ["brand"], labelKey: "brand", format: "plain" },
    { keys: ["model", "refModel"], labelKey: "model", format: "plain" },
    { keys: ["boxPapers", "box_papers", "documents"], labelKey: "boxPapers", format: "plain" },
    { keys: ["mechanism"], labelKey: "mechanism", format: "plain" },
    { keys: ["condition", "conditie", "stare"], labelKey: "condition", format: "plain" },
    { keys: ["year", "optionalYear", "purchaseYear"], labelKey: "year", format: "plain" },
    { keys: ["location"], labelKey: "location", format: "plain" },
  ],
  Gadgets: [
    { keys: ["brand"], labelKey: "brand", format: "plain" },
    { keys: ["model", "specs"], labelKey: "model", format: "plain" },
    { keys: ["condition", "stare"], labelKey: "condition", format: "plain" },
    { keys: ["storage"], labelKey: "storage", format: "plain" },
    { keys: ["warranty", "waranty"], labelKey: "warranty", format: "plain" },
    { keys: ["location"], labelKey: "location", format: "plain" },
  ],
  "Foto & Audio": [
    { keys: ["brand"], labelKey: "brand", format: "plain" },
    { keys: ["model", "specs"], labelKey: "model", format: "plain" },
    { keys: ["condition", "stare"], labelKey: "condition", format: "plain" },
    { keys: ["warranty", "waranty"], labelKey: "warranty", format: "plain" },
    { keys: ["location"], labelKey: "location", format: "plain" },
  ],
  "Afaceri de vânzare": [
    { keys: ["industry", "businessDomain", "domeniu"], labelKey: "industry", format: "plain" },
    { keys: ["location", "locatie"], labelKey: "location", format: "plain" },
    { keys: ["revenue", "cifra"], labelKey: "revenue", format: "eur" },
    { keys: ["profit"], labelKey: "profit", format: "eur" },
    { keys: ["employees", "employees_count"], labelKey: "employees", format: "plain" },
  ],
};

type DetailFormatContext = {
  numberLocale: string;
  sqmUnit: string;
  kmUnit: string;
  yesLabel: string;
  noLabel: string;
};

function detailValuePresent(v: unknown): boolean {
  if (v === undefined || v === null) return false;
  if (typeof v === "number") return Number.isFinite(v);
  if (typeof v === "boolean") return true;
  if (typeof v === "string") return v.trim() !== "";
  return true;
}

function getDetailValue(adData: Record<string, unknown>, key: string): unknown {
  const root = adData[key];
  if (detailValuePresent(root)) return root;
  const details = adData.details;
  if (details !== null && details !== undefined && typeof details === "object" && !Array.isArray(details)) {
    const d = details as Record<string, unknown>;
    const nested = d[key];
    if (detailValuePresent(nested)) return nested;
  }
  return undefined;
}

function pickFirstPresent(adData: Record<string, unknown>, keys: readonly string[]): unknown {
  for (const k of keys) {
    const v = getDetailValue(adData, k);
    if (detailValuePresent(v)) return v;
  }
  return undefined;
}

function formatMoneyEURIfNumeric(raw: unknown, numberLocale: string): string {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return `€${raw.toLocaleString(numberLocale)}`;
  }
  if (typeof raw === "string") {
    const t = raw.trim();
    if (/[a-zA-ZîâășțÎÂĂȘȚ]/.test(t)) return t;
    if (/^[\d\s.,€-]+$/.test(t)) {
      const normalized = t.replace(/€/g, "").replace(/\u00a0/g, "").replace(/\s/g, "").replace(/\./g, "").replace(",", ".");
      const n = Number(normalized);
      if (Number.isFinite(n)) return `€${n.toLocaleString(numberLocale)}`;
    }
    return t;
  }
  return String(raw ?? "").trim();
}

function formatSqm(raw: unknown, ctx: DetailFormatContext): string {
  if (typeof raw === "number" && Number.isFinite(raw))
    return `${raw.toLocaleString(ctx.numberLocale)} ${ctx.sqmUnit}`;
  const s = String(raw).trim();
  if (/mp|m²|m2|sqm/i.test(s)) return s;
  return `${s} ${ctx.sqmUnit}`;
}

function formatKm(raw: unknown, ctx: DetailFormatContext): string {
  if (typeof raw === "number" && Number.isFinite(raw))
    return `${raw.toLocaleString(ctx.numberLocale)} ${ctx.kmUnit}`;
  const s = String(raw).trim();
  if (/km\b/i.test(s)) return s;
  const n = Number(String(s).replace(/\s|\./g, "").replace(",", "."));
  if (Number.isFinite(n)) return `${n.toLocaleString(ctx.numberLocale)} ${ctx.kmUnit}`;
  return `${s} ${ctx.kmUnit}`;
}

function formatTva(raw: unknown, yesLabel: string, noLabel: string): string {
  if (typeof raw === "boolean") return raw ? yesLabel : noLabel;
  if (typeof raw === "string") {
    const low = raw.trim().toLowerCase();
    if (low === "true" || low === "da" || low === "yes" || low === "1") return yesLabel;
    if (low === "false" || low === "nu" || low === "no" || low === "0") return noLabel;
  }
  return String(raw).trim();
}

function formatDetailField(raw: unknown, format: DetailFormat, ctx: DetailFormatContext): string {
  switch (format) {
    case "mp":
      return formatSqm(raw, ctx);
    case "km":
      return formatKm(raw, ctx);
    case "eur":
      return formatMoneyEURIfNumeric(raw, ctx.numberLocale);
    case "tva_boolean":
      return formatTva(raw, ctx.yesLabel, ctx.noLabel);
    default:
      return typeof raw === "number" ? String(raw) : String(raw).trim();
  }
}

type AnuntClientProps = {
  initialListing: PublicListingRow;
  initialSeller: ListingSellerContext;
  initialSimilar: PublicListingRow[];
};

export default function AnuntClient({
  initialListing,
  initialSeller,
  initialSimilar,
}: AnuntClientProps) {
  const t = useTranslations("ListingDetail");
  const locale = useLocale();
  const numberLocale = getNumberLocale(locale);
  const detailFormatCtx: DetailFormatContext = {
    numberLocale,
    sqmUnit: t("details.sqmUnit"),
    kmUnit: t("details.kmUnit"),
    yesLabel: t("details.yes"),
    noLabel: t("details.no"),
  };

  const listingTitle = resolveListingField(
    initialListing,
    "title",
    locale,
    t("defaults.listingTitle"),
  );
  const showSocialPromo = listingShowsSocialPromo({
    status: typeof initialListing.status === "string" ? initialListing.status : null,
    is_seed: initialListing.is_seed === true,
    sale_strategy:
      typeof initialListing.sale_strategy === "string" ? initialListing.sale_strategy : null,
    listing_kind:
      typeof initialListing.listing_kind === "string" ? initialListing.listing_kind : null,
    details: initialListing.details,
  });
  const listingDescription = resolveListingField(
    initialListing,
    "description",
    locale,
    "",
  );

  const formatPrice = (value: number | null | undefined) =>
    formatEurAmount(Number(value), locale);
  const formatListingPrice = (value: unknown) => {
    if (!isValidPrice(value)) return null;
    return formatEurAmount(Number(value), locale);
  };
  const [isFavorite, setIsFavorite] = useState(false);
  const [activeModal, setActiveModal] = useState<ListingModalId | null>(null);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [imageLightboxOpen, setImageLightboxOpen] = useState(false);
  const [financingModalOpen, setFinancingModalOpen] = useState(false);

  const [adData] = useState<PublicListingRow>(initialListing);
  const [similarAds] = useState<PublicListingRow[]>(initialSimilar);
  const [offerPrice, setOfferPrice] = useState(Number(initialListing.exit_price) || 0);
  const funnelListingParams = useMemo(
    () => ({
      locale: locale === "en" ? "en" : "ro",
      category: categoryLabelToTrackingKey(String(adData.category || "")),
      funnel_source: "listing_detail" as const,
      sale_strategy:
        normalizeSaleType(adData.sale_strategy) === "auction"
          ? ("auction" as const)
          : ("direct" as const),
    }),
    [adData.category, adData.sale_strategy, locale],
  );
  const listingViewOnceRef = useRef(false);
  const whatsappLock = useRef(false);

  const fm = useMemo(
    () => getFutureMobilityDetails(adData.details),
    [adData.details],
  );
  const showPremiumSeller = useMemo(
    () => isPremiumSellerListing(adData),
    [adData],
  );
  const showFinancingCalculator = useMemo(
    () => isFinancingCalculatorEnabled(adData),
    [adData],
  );
  const financingVehiclePrice = useMemo(
    () => (showFinancingCalculator ? getFinancingVehiclePrice(adData) : null),
    [adData, showFinancingCalculator],
  );
  const pricingMode = getPricingMode(adData.details);
  const isEvaluatedPricing = pricingMode === "evaluated";
  const isPriceOnRequest = pricingMode === "price_on_request";
  const isFmOrderLike = fm ? isFutureMobilityOrderLike(fm) : false;
  const hasValidFmPrice =
    typeof adData.exit_price === "number" &&
    Number.isFinite(adData.exit_price) &&
    adData.exit_price > 0;
  const showDiscount =
    !isFmOrderLike &&
    isEvaluatedPricing &&
    Number.isFinite(Number(adData.discount)) &&
    Number(adData.discount) > 0;
  const showLiquidityScore = false; // public liquidity score removed — invented from discount
  const hasValidExitPrice = isValidPrice(adData.exit_price);
  const canUseClassicOfferFlow = !isPriceOnRequest && hasValidExitPrice;

  const fmBadgeLabelsForCard = (details: unknown): string[] | undefined => {
    const parsed = getFutureMobilityDetails(details);
    if (!parsed?.badges?.length) return undefined;
    const labelMap: Record<FutureMobilityBadgeId, string> = {
      FUTURE_COLLECTION: t("futureMobility.badges.futureCollection"),
      IMPORT_PREMIUM: t("futureMobility.badges.importPremium"),
      EV_PREMIUM: t("futureMobility.badges.evPremium"),
      CONFIGURABIL: t("futureMobility.badges.configurable"),
    };
    const labels = parsed.badges
      .map((badge) => labelMap[badge])
      .filter((label): label is string => Boolean(label));
    return labels.length > 0 ? labels : undefined;
  };

  const [sellerProfile] = useState(initialSeller.profile);
  const [sellerOtherListings] = useState<PublicListingRow[]>(initialSeller.otherListings);
  const [sellerActiveCount] = useState<number | null>(initialSeller.activeCount);
  const [shareCopiedKey, setShareCopiedKey] = useState<string | null>(null);
  const [shareFallbackText, setShareFallbackText] = useState<string | null>(null);
  const [canQuickShare, setCanQuickShare] = useState(false);

  const [buyerPhone, setBuyerPhone] = useState("");
  const [buyerEmail, setBuyerEmail] = useState("");
  const [offerMessage, setOfferMessage] = useState("");
  const [offerHeardFrom, setOfferHeardFrom] = useState("");
  const [isSubmittingOffer, setIsSubmittingOffer] = useState(false);
  const [offerSuccess, setOfferSuccess] = useState(false);
  const [offerActionMessage, setOfferActionMessage] = useState<{ type: "error"; text: string } | null>(null);

  const [acceptPhone, setAcceptPhone] = useState("");
  const [acceptEmail, setAcceptEmail] = useState("");
  const [isAccepting, setIsAccepting] = useState(false);
  const [acceptSuccess, setAcceptSuccess] = useState(false);
  const [acceptActionMessage, setAcceptActionMessage] = useState<{ type: "error"; text: string } | null>(null);

  const [inquiryPhone, setInquiryPhone] = useState("");
  const [inquiryMessage, setInquiryMessage] = useState("");
  const [inquiryConsent, setInquiryConsent] = useState(false);
  const [isSubmittingInquiry, setIsSubmittingInquiry] = useState(false);
  const [inquirySuccess, setInquirySuccess] = useState(false);
  const [inquiryActionMessage, setInquiryActionMessage] = useState<{ type: "error"; text: string } | null>(null);
  const [viewingOpen, setViewingOpen] = useState(false);
  const [viewingName, setViewingName] = useState("");
  const [viewingPhone, setViewingPhone] = useState("");
  const [viewingSlot, setViewingSlot] = useState<ViewingSlotValue | "">("");
  const [viewingMessage, setViewingMessage] = useState("");
  const [viewingConsent, setViewingConsent] = useState(false);
  const [isSubmittingViewing, setIsSubmittingViewing] = useState(false);
  const [viewingSuccess, setViewingSuccess] = useState(false);
  const [viewingActionMessage, setViewingActionMessage] = useState<{ type: "error"; text: string } | null>(null);
  const [scheduleLeadOpen, setScheduleLeadOpen] = useState(false);
  const [scheduleName, setScheduleName] = useState("");
  const [schedulePhone, setSchedulePhone] = useState("");
  const [scheduleSlot, setScheduleSlot] = useState<ViewingSlotValue | "">("");
  const [scheduleDate, setScheduleDate] = useState("");
  const [scheduleTime, setScheduleTime] = useState("");
  const [scheduleMessage, setScheduleMessage] = useState("");
  const [scheduleConsent, setScheduleConsent] = useState(false);
  const [isSubmittingScheduleLead, setIsSubmittingScheduleLead] = useState(false);
  const [scheduleLeadSuccess, setScheduleLeadSuccess] = useState(false);
  const [scheduleLeadRef, setScheduleLeadRef] = useState<string | null>(null);
  const [scheduleLeadActionMessage, setScheduleLeadActionMessage] = useState<{
    type: "error";
    text: string;
  } | null>(null);

  const router = useRouter();
  const [isOpeningRoom, setIsOpeningRoom] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [roomError, setRoomError] = useState<string | null>(null);

  // Deschide (sau creează) camera de negociere între investitor și vânzător pentru acest anunț.
  const openNegotiationRoom = async () => {
    setRoomError(null);

    const {
      data: { user },
    } = await supabase.auth.getUser();

    // Neautentificat → trimitem la login (modal).
    if (!user) {
      setShowAuthModal(true);
      return;
    }

    // user_id is required here: negotiation_rooms.seller_id and the own-listing guard.
    const sellerId =
      typeof adData.user_id === "string" && adData.user_id.trim()
        ? adData.user_id.trim()
        : null;

    if (!sellerId) {
      setRoomError(t("errors.sellerUnavailable"));
      return;
    }
    if (user.id === sellerId) {
      setRoomError(t("errors.ownListing"));
      return;
    }

    setIsOpeningRoom(true);
    try {
      // Verificăm dacă există deja o cameră pentru (listing, buyer, seller).
      const { data: existing, error: lookupError } = await supabase
        .from("negotiation_rooms")
        .select("id")
        .eq("listing_id", adData.id)
        .eq("buyer_id", user.id)
        .eq("seller_id", sellerId)
        .maybeSingle();

      if (lookupError) throw lookupError;

      let roomId = existing?.id as string | undefined;

      if (!roomId) {
        const { data: created, error: insertError } = await supabase
          .from("negotiation_rooms")
          .insert({
            listing_id: adData.id,
            buyer_id: user.id,
            seller_id: sellerId,
          })
          .select("id")
          .single();

        if (insertError) throw insertError;
        roomId = created?.id as string | undefined;
      }

      if (!roomId) throw new Error("room_id missing");

      trackEvent("open_negotiation_room", {
        listing_id: adData.id,
        category: adData.category || "unknown",
      });

      router.push(`/negociere/${roomId}`);
    } catch (err) {
      console.error("[negociere] Eroare deschidere cameră:", err);
      setRoomError(t("errors.roomOpenFailed"));
      setIsOpeningRoom(false);
    }
  };

  useEffect(() => {
    if (!imageLightboxOpen) return;
    if (!adData) {
      setImageLightboxOpen(false);
      return;
    }
    const urls = Array.isArray(adData.images)
      ? adData.images.filter((img): img is string => typeof img === "string" && img.trim().length > 0)
      : [];
    if (urls.length === 0) {
      setImageLightboxOpen(false);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setImageLightboxOpen(false);
        return;
      }
      if (urls.length <= 1) return;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setCurrentImageIndex((i) => (i - 1 + urls.length) % urls.length);
      }
      if (e.key === "ArrowRight") {
        e.preventDefault();
        setCurrentImageIndex((i) => (i + 1) % urls.length);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [imageLightboxOpen, adData]);

  useEffect(() => {
    if (!adData?.id) return;
    if (adData.status !== "active") return;
    if (listingViewOnceRef.current) return;
    listingViewOnceRef.current = true;
    trackListingViewed({
      listingId: adData.id,
      category: adData.category,
      price: adData.exit_price,
    });
    trackEvent("view_listing", {
      listing_id: adData.id,
      category: adData.category || "unknown",
      status: "active",
      ...(fm
        ? {
            collection: "future_mobility",
            ...(fm.model_slug ? { model_slug: fm.model_slug } : {}),
            ...(fm.availability_type ? { availability_type: fm.availability_type } : {}),
          }
        : {}),
    });
    trackFunnelEvent("listing_view", funnelListingParams);
  }, [adData, fm, funnelListingParams]);

  useEffect(() => {
    setCanQuickShare(typeof navigator !== "undefined" && typeof navigator.share === "function");
  }, []);

  const openOfferModal = useCallback((interactionSource?: "deep_link") => {
    if (interactionSource !== "deep_link") {
      reportListingTrafficClick("offer_click");
    }
    trackFunnelEvent("offer_started", {
      ...funnelListingParams,
      ...(interactionSource ? { interaction_source: interactionSource } : {}),
    });
    trackOfferOpened({
      listingId: adData.id,
      category: adData.category,
      interactionSource: interactionSource,
    });
    setActiveModal("offer");
    setOfferSuccess(false);
    setOfferActionMessage(null);
  }, [adData.category, adData.id, funnelListingParams]);

  const offerDeepLinkOnceRef = useRef(false);
  useEffect(() => {
    if (!canUseClassicOfferFlow || offerDeepLinkOnceRef.current) return;
    if (!isListingOfferDeepLink(window.location.search, window.location.hash)) return;
    const timer = window.setTimeout(() => {
      if (offerDeepLinkOnceRef.current) return;
      offerDeepLinkOnceRef.current = true;
      openOfferModal("deep_link");
    }, 0);
    return () => window.clearTimeout(timer);
  }, [canUseClassicOfferFlow, openOfferModal]);

  const insertOfferRow = async (row: Record<string, unknown>, heardFrom?: string | null) => {
    const result = await insertListingOfferRow(
      async (payload) => {
        const { error } = await supabase.from("listing_offers").insert(payload);
        return { error };
      },
      row,
      resolveOfferSubmitAttribution(heardFrom),
    );
    return result.error;
  };

  const submitListingOffer = async () => {
    if (!buyerPhone || !offerPrice) return;
    setIsSubmittingOffer(true);
    setOfferActionMessage(null);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      const error = await insertOfferRow({
        listing_id: adData.id,
        buyer_user_id: user ? user.id : null,
        offer_price: Number(offerPrice),
        buyer_phone: buyerPhone,
        buyer_email: buyerEmail,
        message: offerMessage,
        status: "new",
      }, offerHeardFrom);
      if (error) throw error;
      reportListingTrafficLead("offer");
      trackEvent("submit_listing_offer", {
        interaction_source: "listing_detail",
        listing_id: adData.id,
        category: adData.category || "unknown",
        offer_type: "custom_offer",
        amount: Number(offerPrice),
        status: "success",
      });
      trackFunnelEvent("offer_submitted", funnelListingParams, { skipOnce: true });
      trackOfferSubmitted({
        listingId: adData.id,
        category: adData.category,
        offerType: "custom_offer",
      });
      setOfferSuccess(true);
      setBuyerPhone("");
      setBuyerEmail("");
      setOfferMessage("");
      setOfferHeardFrom("");
    } catch (err) {
      console.error(err);
      setOfferActionMessage({
        type: "error",
        text: t("errors.offerSubmitFailed"),
      });
    } finally {
      setIsSubmittingOffer(false);
    }
  };

  const submitAcceptExitPrice = async () => {
    if (!acceptPhone) return;
    setIsAccepting(true);
    setAcceptActionMessage(null);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      const error = await insertOfferRow({
        listing_id: adData.id,
        buyer_user_id: user ? user.id : null,
        offer_price: adData.exit_price,
        buyer_phone: acceptPhone,
        buyer_email: acceptEmail,
        message: "⚠️ CLIENTUL A ACCEPTAT PREȚUL DE EXIT ȘI DOREȘTE TRANZACȚIA ACUM!",
        status: "accepted_exit_price",
      });
      if (error) throw error;
      reportListingTrafficLead("offer");
      trackEvent("submit_accept_exit_price", {
        interaction_source: "listing_detail",
        listing_id: adData.id,
        category: adData.category || "unknown",
        offer_type: "exit_price",
        amount: Number(adData.exit_price),
        status: "success",
      });
      trackOfferSubmitted({
        listingId: adData.id,
        category: adData.category,
        offerType: "exit_price",
      });
      setAcceptSuccess(true);
    } catch (err) {
      console.error(err);
      setAcceptActionMessage({
        type: "error",
        text: t("errors.acceptSubmitFailed"),
      });
    } finally {
      setIsAccepting(false);
    }
  };

  if (!adData) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F7F4EC] p-6 text-center font-sans antialiased">
        <div className="w-full max-w-lg rounded-[2rem] border-[3px] border-black bg-white p-10 shadow-[12px_12px_0_0_#FFD100]">
          <span className="mb-6 block text-5xl opacity-70" aria-hidden>
            📭
          </span>
          <h1 className="mb-4 text-2xl font-black uppercase italic leading-tight tracking-tight md:text-3xl">
            {t("unavailable.title")}
          </h1>
          <p className="mb-10 text-sm font-medium text-neutral-600">
            {t("unavailable.description")}
          </p>
          <Link
            href="/"
            className="inline-block w-full rounded-2xl border-[3px] border-black bg-black py-4 text-xs font-black uppercase tracking-widest text-[#FFD100] transition hover:brightness-110"
          >
            {t("unavailable.backHome")}
          </Link>
        </div>
      </div>
    );
  }

  const maxOffer = Math.max(1, Math.round(Number(adData.exit_price) || 0));
  const minOffer = Math.max(1, Math.round(maxOffer * 0.7));
  const offerStep = maxOffer - minOffer <= 1000 ? 100 : 1000;
  const clampOfferPrice = (value: number) => {
    if (!Number.isFinite(value)) return minOffer;
    return Math.min(maxOffer, Math.max(minOffer, Math.round(value)));
  };
  const displayImages = Array.isArray(adData.images)
    ? adData.images.filter((img): img is string => typeof img === "string" && img.trim().length > 0)
    : [];

  const sellerDisplayName = resolvePublicSellerDisplayName(
    sellerProfile,
    t("defaults.sellerName"),
  );
  const displayedActiveListingCount = resolveSellerActiveListingCount({
    counted: sellerActiveCount,
    otherPublicCount: sellerOtherListings.length,
  });

  const isAuctionDetail = normalizeSaleType(adData.sale_strategy) === "auction";
  const auctionOfferTotalForUi = isAuctionDetail ? parseListingOfferCount(adData.offer_count) : 0;
  const auctionOffersReceived =
    isAuctionDetail && auctionOfferTotalForUi > 0
      ? t("auction.offersReceived", { count: auctionOfferTotalForUi })
      : null;
  const auctionHighest =
    isAuctionDetail && Number(adData.highest_offer) > 0
      ? t("auction.highestOffer", {
          amount: formatEurAmount(Number(adData.highest_offer), locale),
        })
      : null;
  const auctionFereastra = (() => {
    if (!isAuctionDetail || adData.expires_at == null) return null;
    const d = new Date(String(adData.expires_at));
    if (Number.isNaN(d.getTime())) return null;
    const formatted = new Intl.DateTimeFormat(numberLocale, {
      day: "numeric",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(d);
    return t("auction.biddingWindowUntil", { date: formatted });
  })();
  const sellerMemberSince = formatMemberSince(sellerProfile?.created_at, locale);
  const keyFactLabels = {
    year: t("detailV2.keyFacts.labels.year"),
    mileage: t("detailV2.keyFacts.labels.mileage"),
    fuel: t("detailV2.keyFacts.labels.fuel"),
    power: t("detailV2.keyFacts.labels.power"),
    transmission: t("detailV2.keyFacts.labels.transmission"),
    bodyType: t("detailV2.keyFacts.labels.bodyType"),
    drivetrain: t("detailV2.keyFacts.labels.drivetrain"),
    range: t("detailV2.keyFacts.labels.range"),
    battery: t("detailV2.keyFacts.labels.battery"),
    surface: t("detailV2.keyFacts.labels.surface"),
    landSurface: t("detailV2.keyFacts.labels.landSurface"),
    rooms: t("detailV2.keyFacts.labels.rooms"),
    location: t("detailV2.keyFacts.labels.location"),
    pricePerSqm: t("detailV2.keyFacts.labels.pricePerSqm"),
    brand: t("detailV2.keyFacts.labels.brand"),
    model: t("detailV2.keyFacts.labels.model"),
    condition: t("detailV2.keyFacts.labels.condition"),
    fullSet: t("detailV2.keyFacts.labels.fullSet"),
    material: t("detailV2.keyFacts.labels.material"),
    revenue: t("detailV2.keyFacts.labels.revenue"),
    profit: t("detailV2.keyFacts.labels.profit"),
    employees: t("detailV2.keyFacts.labels.employees"),
    warranty: t("detailV2.keyFacts.labels.warranty"),
    storage: t("detailV2.keyFacts.labels.storage"),
    offers: t("detailV2.keyFacts.labels.offers"),
    timeLeft: t("detailV2.keyFacts.labels.timeLeft"),
  };
  const keyFacts = getListingKeyFacts(adData, locale, keyFactLabels);
  const askedPrice = publicAskedPrice(adData.details, adData.exit_price);
  const formattedAskedPrice = formatListingPrice(askedPrice);
  const priceAdvantage = publicListingPriceAdvantage(adData);
  const catalogOffer = isCatalogOffer(adData.listing_kind);
  const ctaMode = getListingCtaMode({
    category: adData.category ?? null,
    details: adData.details,
    sale_strategy: adData.sale_strategy ?? null,
    isFinancingEnabled: showFinancingCalculator,
    listing_kind: adData.listing_kind,
  });
  const offerFirstCta = isOfferFirstListingCta({
    ctaMode,
    canUseClassicOfferFlow,
  });
  const scheduleViewingCta = adData.scheduleViewingCta === true;
  const scheduleTestDrive = listingCategoryIsAuto(adData.category);
  const primaryOfferLabel = scheduleViewingCta
    ? t("detailV2.cta.primaryScheduleViewingWhatsApp")
    : t("detailV2.cta.primaryMakeOffer");
  const offerAriaLabel = scheduleViewingCta
    ? t("mobileCta.scheduleViewingWhatsAppAria")
    : t("mobileCta.offerAria");
  const showMobileCta = isListingMobileCtaEligible(adData);

  const onMobileMakeOffer = () => {
    if (scheduleViewingCta) {
      void scheduleViewingOnWhatsApp("mobile_sticky_bar");
      return;
    }
    trackEvent("click_listing_offer_sticky", {
      listing_id: adData.id,
      category: adData.category || "unknown",
      interaction_source: "mobile_sticky_bar",
    });
    if (canUseClassicOfferFlow) {
      openOfferModal();
      return;
    }
    trackFunnelEvent("request_details_click", funnelListingParams);
    if (ctaMode === "catalog_offer" || ctaMode === "on_order") {
      trackEvent("click_request_personalized_offer", {
        listing_id: adData.id,
        category: adData.category || "unknown",
        interaction_source: "mobile_sticky_bar",
        ...(fm
          ? {
              collection: "future_mobility",
              ...(fm.model_slug ? { model_slug: fm.model_slug } : {}),
              ...(fm.availability_type ? { availability_type: fm.availability_type } : {}),
            }
          : {}),
      });
      void openInquiryModal();
      return;
    }
    trackEvent("click_listing_inquiry", {
      listing_id: adData.id,
      category: adData.category || "unknown",
      interaction_source: "mobile_sticky_bar",
    });
    void openInquiryModal();
  };

  const renderTitle = (title: string) => {
    if (!title) return null;
    const words = title.split(" ");
    const lastWord = words.pop();
    return (
      <>
        {words.join(" ")}{" "}
        <span className="text-[#FFD100] underline decoration-black decoration-[3px] underline-offset-4">
          {lastWord}
        </span>
      </>
    );
  };

  const renderTechnicalDetails = () => {
    const ad = adData as Record<string, unknown>;
    const defs =
      typeof adData.category === "string" ? DETAILS_BY_CATEGORY[adData.category] : undefined;

    const coveredByKeyFacts = new Set(keyFacts.map((f) => f.key));
    const hideOverlap = keyFacts.length >= 3;

    const rows: { label: string; display: string }[] = [];
    if (defs?.length) {
      for (const def of defs) {
        if (hideOverlap && coveredByKeyFacts.has(def.labelKey as (typeof keyFacts)[number]["key"])) {
          continue;
        }
        const raw =
          def.labelKey === "location"
            ? listingLocationLabelFromUnknown(ad.details, ad.location) ??
              pickFirstPresent(ad, def.keys)
            : pickFirstPresent(ad, def.keys);
        if (!detailValuePresent(raw)) continue;
        rows.push({
          label: t(`details.fields.${def.labelKey}` as "details.fields.year"),
          display: formatDetailField(raw, def.format, detailFormatCtx),
        });
      }
    }

    if (rows.length === 0) {
      if (hideOverlap) return null;
      return (
        <p className="mt-6 text-sm font-medium italic text-neutral-500">
          {t("details.empty")}
        </p>
      );
    }

    return (
      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
        {rows.map(({ label, display }, idx) => (
          <div
            key={`${label}-${idx}`}
            className="rounded-xl border border-black/15 bg-neutral-50/80 p-4 md:rounded-2xl"
          >
            <p className="mb-1 text-[9px] font-black uppercase tracking-widest text-neutral-400">
              {label}
            </p>
            <p className="font-bold leading-snug text-black [overflow-wrap:anywhere]">{display}</p>
          </div>
        ))}
      </div>
    );
  };

  const trustKycChipLabel =
    sellerProfile?.kyc_status === "verified" ? t("trust.verifiedIdentity") : null;

  const canShowShareKit = adData?.status === "active" && adData?.is_seed === false;
  const socialKit = canShowShareKit
    ? buildSocialShareKit({
        id: adData.id,
        title: adData.title,
        category: adData.category,
        market_price:
          typeof adData.market_price === "number" ? adData.market_price : null,
        exit_price: typeof adData.exit_price === "number" ? adData.exit_price : null,
        discount: typeof adData.discount === "number" ? adData.discount : null,
        discount_percentage:
          typeof adData.discount_percentage === "number"
            ? adData.discount_percentage
            : null,
        deal_score: typeof adData.deal_score === "number" ? adData.deal_score : null,
        location: typeof adData.location === "string" ? adData.location : null,
        images: Array.isArray(adData.images) ? adData.images : null,
        sale_strategy:
          typeof adData.sale_strategy === "string" ? adData.sale_strategy : null,
        created_at:
          typeof adData.created_at === "string" ? adData.created_at : null,
        details:
          adData.details !== null &&
          adData.details !== undefined &&
          typeof adData.details === "object" &&
          !Array.isArray(adData.details)
            ? (adData.details as Record<string, unknown>)
            : null,
      })
    : null;

  const copyShareText = async (label: string, text: string) => {
    setShareCopiedKey(null);
    setShareFallbackText(null);
    trackEvent("copy_social_share", {
      listing_id: adData.id,
      channel: label,
    });
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        setShareCopiedKey(label);
        setTimeout(() => setShareCopiedKey((prev) => (prev === label ? null : prev)), 1800);
      } else {
        setShareFallbackText(text);
      }
    } catch {
      setShareFallbackText(text);
    }
  };

  const quickShare = async () => {
    if (!socialKit || !canQuickShare || !navigator.share) return;
    try {
      await navigator.share({
        title: socialKit.headline,
        text: socialKit.shortHook,
        url: socialKit.utm.whatsapp || socialKit.listingUrl,
      });
    } catch {
      // User canceled or platform rejected share; keep silent.
    }
  };

  const openInquiryModal = async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setShowAuthModal(true);
      return;
    }
    setActiveModal("inquiry");
    setInquirySuccess(false);
    setInquiryActionMessage(null);
  };

  const openScheduleViewing = () => {
    void openViewingModal();
  };

  const openViewingModal = () => {
    setViewingOpen(true);
    setViewingSuccess(false);
    setViewingActionMessage(null);
  };

  const viewingErrorCopy = (errorCode: unknown) => {
    if (errorCode === "invalid_phone") return t("errors.inquiryInvalidPhone");
    if (errorCode === "name_required") return t("errors.viewingNameRequired");
    if (errorCode === "invalid_slot") return t("errors.viewingSlotRequired");
    if (errorCode === "invalid_date") return t("errors.viewingDateInvalid");
    if (errorCode === "invalid_time") return t("errors.viewingTimeInvalid");
    if (errorCode === "consent_required") return t("errors.inquiryConsentRequired");
    if (errorCode === "message_too_long") return t("errors.inquiryMessageTooLong");
    if (errorCode === "rate_limited") return t("errors.inquiryRateLimited");
    if (errorCode === "duplicate_inquiry") return t("errors.inquiryDuplicate");
    if (errorCode === "own_listing") return t("errors.ownListing");
    if (errorCode === "listing_unavailable") return t("errors.inquiryListingUnavailable");
    if (errorCode === "origin_rejected") return t("errors.inquiryOriginRejected");
    return t("errors.inquirySubmitFailed");
  };

  const scheduleViewingOnWhatsApp = async (source: "listing_detail" | "mobile_sticky_bar") => {
    if (whatsappLock.current) return;
    whatsappLock.current = true;
    trackEvent("click_schedule_viewing_whatsapp", {
      listing_id: adData.id,
      category: adData.category || "unknown",
      interaction_source: source,
    });
    trackWhatsAppClickGa4("schedule_viewing");
    trackWhatsAppClick({
      listingId: adData.id,
      interactionSource: source,
    });
    const showForm = () => {
      openScheduleViewing();
      setViewingActionMessage({ type: "error", text: t("errors.viewingWhatsAppFailed") });
    };
    try {
      let sessionId: string | null = null;
      try {
        sessionId = readOrCreateVisitSessionId(window.sessionStorage, () => crypto.randomUUID());
      } catch {
        sessionId = null;
      }
      const attribution = resolveViewingAttribution();
      const response = await fetch(`/api/listings/${adData.id}/viewing-whatsapp`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          locale: locale === "en" ? "en" : "ro",
          session_id: sessionId,
          path: window.location.pathname,
          utm: attribution.utm,
          attribution_first: attribution.attribution_first,
          attribution_last: attribution.attribution_last,
          heard_from: attribution.heard_from,
        }),
      });
      const payload = (await response.json().catch(() => null)) as { href?: unknown } | null;
      if (!response.ok || typeof payload?.href !== "string" || !payload.href.startsWith("https://wa.me/")) {
        showForm();
        return;
      }
      const opened = window.open(payload.href, "_blank", "noopener,noreferrer");
      if (!opened) window.location.assign(payload.href);
    } catch {
      showForm();
    } finally {
      whatsappLock.current = false;
    }
  };

  const submitViewingRequest = async () => {
    if (!viewingName.trim()) {
      setViewingActionMessage({ type: "error", text: t("errors.viewingNameRequired") });
      return;
    }
    if (!viewingPhone.trim()) {
      setViewingActionMessage({ type: "error", text: t("errors.inquiryInvalidPhone") });
      return;
    }
    if (!viewingSlot) {
      setViewingActionMessage({ type: "error", text: t("errors.viewingSlotRequired") });
      return;
    }
    if (!viewingConsent) {
      setViewingActionMessage({ type: "error", text: t("errors.inquiryConsentRequired") });
      return;
    }
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const attribution = resolveViewingAttribution();
    setIsSubmittingViewing(true);
    setViewingActionMessage(null);
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (session?.access_token) {
      headers.Authorization = `Bearer ${session.access_token}`;
    }
    try {
      const response = await fetch(`/api/listings/${adData.id}/inquiry`, {
        method: "POST",
        credentials: "same-origin",
        headers,
        body: JSON.stringify({
          kind: "viewing",
          name: viewingName,
          phone: viewingPhone,
          preferred_slot: viewingSlot,
          message: viewingMessage,
          consent: viewingConsent,
          locale: locale === "en" ? "en" : "ro",
          utm: attribution.utm,
          attribution_first: attribution.attribution_first,
          attribution_last: attribution.attribution_last,
          heard_from: attribution.heard_from,
        }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        throw Object.assign(new Error("viewing_failed"), {
          errorCode: payload?.error_code,
        });
      }
      setViewingSuccess(true);
      reportListingTrafficLead("inquiry");
      setViewingName("");
      setViewingPhone("");
      setViewingSlot("");
      setViewingMessage("");
      setViewingConsent(false);
      trackEvent("submit_viewing_request", {
        listing_id: adData.id,
        category: adData.category || "unknown",
        status: "recorded",
      });
    } catch (err) {
      const errorCode =
        err && typeof err === "object" && "errorCode" in err
          ? (err as { errorCode?: unknown }).errorCode
          : null;
      setViewingActionMessage({
        type: "error",
        text: viewingErrorCopy(errorCode),
      });
    } finally {
      setIsSubmittingViewing(false);
    }
  };

  const inquiryErrorCopy = (errorCode: unknown) => {
    if (errorCode === "invalid_phone") return t("errors.inquiryInvalidPhone");
    if (errorCode === "message_too_long") return t("errors.inquiryMessageTooLong");
    if (errorCode === "rate_limited") return t("errors.inquiryRateLimited");
    if (errorCode === "duplicate_inquiry") return t("errors.inquiryDuplicate");
    if (errorCode === "own_listing") return t("errors.ownListing");
    if (errorCode === "listing_unavailable") return t("errors.inquiryListingUnavailable");
    if (errorCode === "origin_rejected") return t("errors.inquiryOriginRejected");
    if (errorCode === "consent_required") return t("errors.inquiryConsentRequired");
    if (errorCode === "auth_required") {
      setShowAuthModal(true);
      return t("errors.inquirySubmitFailed");
    }
    return t("errors.inquirySubmitFailed");
  };

  const submitListingInquiry = async () => {
    if (!inquiryPhone || !inquiryConsent) return;
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session?.access_token) {
      setShowAuthModal(true);
      return;
    }
    const accessToken = session.access_token;
    setIsSubmittingInquiry(true);
    setInquiryActionMessage(null);
    try {
      const response = await fetch(`/api/listings/${adData.id}/inquiry`, {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          phone: inquiryPhone,
          message: inquiryMessage,
          consent: inquiryConsent,
          locale: locale === "en" ? "en" : "ro",
        }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        throw Object.assign(new Error("inquiry_failed"), {
          errorCode: payload?.error_code,
        });
      }
      setInquirySuccess(true);
      reportListingTrafficLead("inquiry");
      setInquiryPhone("");
      setInquiryMessage("");
      setInquiryConsent(false);
      trackEvent("submit_listing_inquiry", {
        listing_id: adData.id,
        category: adData.category || "unknown",
        status: "recorded",
      });
    } catch (err) {
      const errorCode =
        err && typeof err === "object" && "errorCode" in err
          ? (err as { errorCode?: unknown }).errorCode
          : null;
      setInquiryActionMessage({
        type: "error",
        text: inquiryErrorCopy(errorCode),
      });
    } finally {
      setIsSubmittingInquiry(false);
    }
  };

  const openScheduleLeadModal = () => {
    setScheduleLeadOpen(true);
    setScheduleLeadSuccess(false);
    setScheduleLeadRef(null);
    setScheduleLeadActionMessage(null);
  };

  const onScheduleSlotChange = (value: ViewingSlotValue) => {
    setScheduleSlot(value);
    if (value === "today") setScheduleDate(bucharestISODate());
    else if (value === "tomorrow") setScheduleDate(bucharestISODate(new Date(), 1));
    else setScheduleDate("");
  };

  const onScheduleDateChange = (value: string) => {
    setScheduleDate(value);
    const derived = value ? slotForPreferredDate(value) : null;
    if (derived) setScheduleSlot(derived);
  };

  const submitScheduleLead = async () => {
    if (!scheduleName.trim()) {
      setScheduleLeadActionMessage({ type: "error", text: t("errors.viewingNameRequired") });
      return;
    }
    if (!schedulePhone.trim()) {
      setScheduleLeadActionMessage({ type: "error", text: t("errors.inquiryInvalidPhone") });
      return;
    }
    if (!scheduleSlot && !scheduleDate) {
      setScheduleLeadActionMessage({ type: "error", text: t("errors.viewingSlotRequired") });
      return;
    }
    if (!scheduleConsent) {
      setScheduleLeadActionMessage({ type: "error", text: t("errors.inquiryConsentRequired") });
      return;
    }
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const attribution = resolveViewingAttribution();
    setIsSubmittingScheduleLead(true);
    setScheduleLeadActionMessage(null);
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (session?.access_token) {
      headers.Authorization = `Bearer ${session.access_token}`;
    }
    const slot =
      scheduleSlot ||
      (scheduleDate ? slotForPreferredDate(scheduleDate) : null) ||
      "this_week";
    try {
      const response = await fetch(`/api/listings/${adData.id}/viewing-request`, {
        method: "POST",
        credentials: "same-origin",
        headers,
        body: JSON.stringify({
          kind: "viewing",
          name: scheduleName,
          phone: schedulePhone,
          preferred_slot: slot,
          preferred_date: scheduleDate || null,
          preferred_time: scheduleTime || null,
          message: scheduleMessage,
          consent: scheduleConsent,
          locale: locale === "en" ? "en" : "ro",
          utm: attribution.utm,
          attribution_first: attribution.attribution_first,
          attribution_last: attribution.attribution_last,
          heard_from: attribution.heard_from,
        }),
      });
      const payload = (await response.json().catch(() => null)) as {
        error_code?: unknown;
        ref?: unknown;
      } | null;
      if (!response.ok) {
        throw Object.assign(new Error("schedule_lead_failed"), {
          errorCode: payload?.error_code,
        });
      }
      setScheduleLeadRef(typeof payload?.ref === "string" ? payload.ref : null);
      setScheduleLeadSuccess(true);
      reportListingTrafficLead("inquiry");
      setScheduleName("");
      setSchedulePhone("");
      setScheduleSlot("");
      setScheduleDate("");
      setScheduleTime("");
      setScheduleMessage("");
      setScheduleConsent(false);
      trackEvent("submit_schedule_viewing_lead", {
        listing_id: adData.id,
        category: adData.category || "unknown",
        status: "recorded",
      });
    } catch (err) {
      const errorCode =
        err && typeof err === "object" && "errorCode" in err
          ? (err as { errorCode?: unknown }).errorCode
          : null;
      setScheduleLeadActionMessage({
        type: "error",
        text: viewingErrorCopy(errorCode),
      });
    } finally {
      setIsSubmittingScheduleLead(false);
    }
  };

  const cryptoNotice = readListingCryptoPayment(adData);
  const renderConversionPanel = () => (
    <div className="rounded-[2rem] border-[3px] border-black bg-white p-5 shadow-[10px_10px_0_0_rgba(0,0,0,0.95)] md:p-6 md:shadow-[12px_12px_0_0_#FFD100]">
      <div className="mb-4 space-y-2.5">
        {!askedPrice &&
        !priceAdvantage &&
        !isFmOrderLike &&
        isEvaluatedPricing &&
        hasPublicMarketComparison(adData) ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-100 pb-2">
            <span className="text-[10px] font-bold uppercase tracking-wide text-neutral-500">
              {t("pricing.marketPrice")}
            </span>
            <span className="font-black italic opacity-35 line-through [font-size:clamp(1rem,3vw,1.25rem)]">
              {formatListingPrice(adData.market_price)}
            </span>
          </div>
        ) : null}
        {(hasValidFmPrice || (!isFmOrderLike && hasValidExitPrice)) ? (
          <div className="flex w-full flex-col gap-0.5">
            {formattedAskedPrice ? (
              <p className="mb-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className="text-[10px] font-bold uppercase tracking-wide text-neutral-500">
                  {t("pricing.askedPrice")}
                </span>
                <span className="font-black italic opacity-35 line-through [font-size:clamp(1rem,3vw,1.25rem)]">
                  {formattedAskedPrice}
                </span>
              </p>
            ) : null}
            <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-neutral-500">
              {isFmOrderLike && hasValidFmPrice
                ? t("futureMobility.guidancePriceFrom")
                : t("pricing.exitPrice")}
            </span>
            <span className="w-full break-words font-black italic leading-[0.95] tracking-tight [font-size:clamp(2rem,5vw,2.75rem)]">
              {formatListingPrice(adData.exit_price)}
            </span>
          </div>
        ) : null}
        {showDiscount && !priceAdvantage && askedPrice == null ? (
          <div className="inline-flex rounded-md border border-black/80 bg-black px-2.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-[#FFD100]">
            {t("pricing.discountFromMarket", {
              percent: Math.round(Number(adData.discount)),
            })}
          </div>
        ) : null}
        {cryptoNotice.mode !== "none" ? (
          <div className="rounded-2xl border-2 border-black bg-[#FFF9E8] px-4 py-3 text-sm font-medium leading-relaxed text-neutral-800">
            <p className="text-[10px] font-black uppercase tracking-widest text-black">
              {t("cryptoPayment.badge")}
            </p>
            <p className="mt-2">
              {t(`cryptoPayment.${cryptoNotice.mode}`, {
                assets: formatCryptoAssetList(cryptoNotice.assets, locale),
              })}
            </p>
            <p className="mt-2 text-xs text-neutral-600">{t("cryptoPayment.disclaimer")}</p>
          </div>
        ) : null}
        {cryptoNotice.mode !== "none" ? (
          <Link
            href="/wallets"
            className="block rounded-2xl border-2 border-black bg-[#111111] px-4 py-3 text-sm font-bold leading-snug text-white shadow-[4px_4px_0_0_#FFD100]"
          >
            {t("hardwareWallet.prompt")}
          </Link>
        ) : null}
        {catalogOffer ? (
          <div className="space-y-2">
            <p>
              <span className="inline-block rounded-md border-2 border-black bg-[#FFD100] px-2 py-0.5 text-[10px] font-black uppercase tracking-[0.14em] text-black">
                {t("detailV2.catalogOffer.tag")}
              </span>
            </p>
            <p className="text-xs font-medium leading-relaxed text-neutral-600">
              {t("detailV2.catalogOffer.explanation")}
            </p>
          </div>
        ) : null}
        {isFmOrderLike && !catalogOffer ? (
          <p className="text-xs font-medium leading-relaxed text-neutral-600">
            {t("futureMobility.partnerConfirmNote")}
          </p>
        ) : null}
      </div>

      <ListingPriceAdvantage
        data={priceAdvantage}
        locale={locale}
        labels={{
          marketReference: t("detailV2.priceAdvantage.marketReference"),
          versusOriginalPrice: t("detailV2.priceAdvantage.versusOriginalPrice"),
          disclaimer: t("detailV2.priceAdvantage.disclaimer"),
          savingsLabel: t("detailV2.priceAdvantage.savingsLabel"),
        }}
      />

      <div className="space-y-2.5">
        <button
          type="button"
          data-schedule-viewing-lead=""
          onClick={() => {
            trackEvent("click_schedule_viewing_lead", {
              listing_id: adData.id,
              category: adData.category || "unknown",
              interaction_source: "listing_detail",
            });
            openScheduleLeadModal();
          }}
          className="w-full rounded-2xl border-[3px] border-black bg-[#FFD100] px-4 py-3.5 text-black shadow-[4px_4px_0_0_#000] transition duration-150 hover:brightness-105 motion-reduce:transition-none"
        >
          <span className="flex items-center justify-center gap-2 text-sm font-black uppercase tracking-wider">
            <Calendar className="h-4 w-4 shrink-0" aria-hidden />
            {t("detailV2.cta.primaryScheduleViewing")}
          </span>
          {scheduleTestDrive ? (
            <span className="mt-0.5 block text-[10px] font-bold uppercase tracking-wide">
              {t("detailV2.cta.scheduleViewingTestDrive")}
            </span>
          ) : null}
        </button>
        <p className="text-center text-[11px] font-semibold leading-relaxed text-neutral-700">
          {t("detailV2.cta.scheduleViewingHint")}
        </p>
        <button
          type="button"
          onClick={() => {
            if (scheduleViewingCta) {
              void scheduleViewingOnWhatsApp("listing_detail");
              return;
            }
            if (offerFirstCta) {
              trackEvent("click_listing_offer", {
                listing_id: adData.id,
                category: adData.category || "unknown",
                interaction_source: "listing_detail",
              });
              openOfferModal();
              return;
            }
            trackFunnelEvent("request_details_click", funnelListingParams);
            if (ctaMode === "catalog_offer" || ctaMode === "on_order") {
              trackEvent("click_request_personalized_offer", {
                listing_id: adData.id,
                category: adData.category || "unknown",
                ...(fm
                  ? {
                      collection: "future_mobility",
                      ...(fm.model_slug ? { model_slug: fm.model_slug } : {}),
                      ...(fm.availability_type
                        ? { availability_type: fm.availability_type }
                        : {}),
                    }
                  : {}),
              });
              void openInquiryModal();
              return;
            }
            if (ctaMode === "auction") {
              trackEvent("click_listing_offer", {
                listing_id: adData.id,
                category: adData.category || "unknown",
              });
              openOfferModal();
              return;
            }
            trackEvent("click_listing_inquiry", {
              listing_id: adData.id,
              category: adData.category || "unknown",
            });
            void openInquiryModal();
          }}
          className="w-full rounded-2xl border-[3px] border-black bg-black py-3.5 font-black uppercase tracking-wider text-[#FFD100] shadow-[5px_5px_0_0_#000] transition duration-150 hover:brightness-110 motion-reduce:transition-none md:py-4 md:text-sm"
        >
          {scheduleViewingCta
            ? primaryOfferLabel
            : offerFirstCta
            ? primaryOfferLabel
            : ctaMode === "catalog_offer"
            ? t("detailV2.cta.primaryCatalogOffer")
            : ctaMode === "auction"
            ? t("detailV2.cta.primaryAuction")
            : ctaMode === "on_order"
              ? t("detailV2.cta.primaryOnOrder")
              : t("detailV2.cta.primaryRequestDetails")}
        </button>
        {scheduleViewingCta ? (
          <button
            type="button"
            onClick={() => {
              trackEvent("click_schedule_viewing", {
                listing_id: adData.id,
                category: adData.category || "unknown",
                interaction_source: "listing_detail",
              });
              openScheduleViewing();
            }}
            className="block w-full py-1 text-center text-sm font-bold text-neutral-800 underline decoration-black/40 underline-offset-4 transition hover:text-black"
          >
            {t("detailV2.cta.secondaryLeaveNumber")}
          </button>
        ) : null}
        {scheduleViewingCta && canUseClassicOfferFlow ? (
          <button
            type="button"
            onClick={() => {
              trackEvent("click_listing_offer", {
                listing_id: adData.id,
                category: adData.category || "unknown",
                interaction_source: "listing_detail",
                source: "viewing_secondary",
              });
              openOfferModal();
            }}
            className="block w-full py-1 text-center text-sm font-bold text-neutral-800 underline decoration-black/40 underline-offset-4 transition hover:text-black"
          >
            {t("detailV2.cta.secondaryMakeOffer")}
          </button>
        ) : null}

        {(ctaMode === "auto_financing" || ctaMode === "on_order") &&
        showFinancingCalculator &&
        financingVehiclePrice ? (
          <button
            type="button"
            onClick={() => {
              trackEvent("open_financing_calculator", {
                listing_id: adData.id,
                partner: financingConfig.partnerId,
              });
              setFinancingModalOpen(true);
            }}
            className="w-full rounded-2xl border-[3px] border-black bg-white py-3 font-black uppercase tracking-wider text-black shadow-[3px_3px_0_0_#000] transition duration-150 hover:bg-neutral-50 motion-reduce:transition-none md:text-xs"
          >
            {t("detailV2.cta.secondaryFinancing")}
          </button>
        ) : null}

        <div className="pt-0.5">
          <p className="mb-1.5 text-[9px] font-bold uppercase tracking-[0.16em] text-neutral-400">
            {t("detailV2.cta.otherOptions")}
          </p>
          <div className="space-y-1.5">
            {offerFirstCta ? (
              <button
                type="button"
                onClick={() => {
                  trackFunnelEvent("request_details_click", funnelListingParams);
                  trackEvent("click_listing_inquiry", {
                    listing_id: adData.id,
                    category: adData.category || "unknown",
                  });
                  void openInquiryModal();
                }}
                className="w-full rounded-lg border border-black/15 bg-transparent px-3 py-2 text-left text-[10px] font-bold uppercase tracking-wide text-neutral-700 transition duration-150 hover:border-black/40 hover:bg-neutral-50 motion-reduce:transition-none"
              >
                {t("detailV2.cta.primaryRequestDetails")}
              </button>
            ) : null}

            {!offerFirstCta && ctaMode !== "auction" && canUseClassicOfferFlow ? (
              <button
                type="button"
                onClick={() => {
                  trackEvent("click_listing_offer", {
                    listing_id: adData.id,
                    category: adData.category || "unknown",
                    source: "secondary",
                  });
                  openOfferModal();
                }}
                className="w-full rounded-lg border border-black/15 bg-transparent px-3 py-2 text-left text-[10px] font-bold uppercase tracking-wide text-neutral-700 transition duration-150 hover:border-black/40 hover:bg-neutral-50 motion-reduce:transition-none"
              >
                {t("detailV2.cta.secondarySendOffer")}
              </button>
            ) : null}

            {!isFmOrderLike && canUseClassicOfferFlow ? (
              <button
                type="button"
                onClick={() => {
                  setActiveModal("accept");
                  setAcceptSuccess(false);
                  setAcceptActionMessage(null);
                }}
                className="w-full rounded-lg border border-black/15 bg-transparent px-3 py-2 text-left text-[10px] font-bold uppercase tracking-wide text-neutral-700 transition duration-150 hover:border-black/40 hover:bg-neutral-50 motion-reduce:transition-none"
              >
                {t("actions.acceptExitPrice")}
              </button>
            ) : null}

            {ctaMode === "auction" && canUseClassicOfferFlow ? (
              <button
                type="button"
                onClick={() => setActiveModal("docs")}
                className="w-full rounded-lg border border-black/15 bg-transparent px-3 py-2 text-left text-[10px] font-bold uppercase tracking-wide text-neutral-700 transition duration-150 hover:border-black/40 hover:bg-neutral-50 motion-reduce:transition-none"
              >
                {t("detailV2.cta.secondaryAuctionTerms")}
              </button>
            ) : null}

            <button
              type="button"
              onClick={openNegotiationRoom}
              disabled={isOpeningRoom}
              className="flex w-full items-center gap-2 rounded-lg border border-black/15 bg-transparent px-3 py-2 text-left text-[10px] font-bold uppercase tracking-wide text-neutral-700 transition duration-150 hover:border-black/40 hover:bg-neutral-50 disabled:opacity-50 motion-reduce:transition-none"
            >
              {isOpeningRoom ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                  {t("actions.openingRoom")}
                </>
              ) : (
                <>
                  <MessagesSquare className="h-3.5 w-3.5" aria-hidden />
                  {t("actions.openNegotiation")}
                </>
              )}
            </button>
          </div>
          {roomError ? (
            <p className="mt-2 text-center text-[11px] font-black uppercase tracking-wide text-red-600">
              {roomError}
            </p>
          ) : null}
        </div>
      </div>

      <ListingTrustSnapshot
        sellerName={sellerDisplayName}
        statusValue={
          showPremiumSeller
            ? t("detailV2.trust.premiumSeller")
            : sellerProfile?.kyc_status === "verified"
              ? t("detailV2.trust.identityVerified")
              : t("detailV2.trust.contactHint")
        }
        contactHint={t("detailV2.trust.contactHint")}
        compact={showPremiumSeller}
      />

      <p className="mt-3 max-w-none rounded-lg border border-neutral-200/80 bg-[#F7F4EC] px-3 py-2 text-left text-[11px] font-medium leading-relaxed text-neutral-700">
        {t("safety.warning")}
      </p>

      <p className="mt-3 text-center text-[10px] font-medium leading-relaxed text-neutral-400">
        {t("safety.comingSoon")}
      </p>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F7F4EC] font-sans text-black selection:bg-[#FFD100]/40 selection:text-black antialiased">
      <div className="mx-auto max-w-[1400px] px-4 pb-20 pt-6 md:px-8 md:py-10">
        <div className="mb-8 flex items-center justify-between gap-4">
          <Link
            href="/"
            className="group inline-flex items-center gap-2 rounded-xl border-[3px] border-black bg-white px-4 py-2 shadow-[4px_4px_0_0_#000] transition hover:-translate-x-px hover:border-[#FFD100]"
          >
            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-black md:text-[11px]">
              {t("navigation.backHome")}
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setIsFavorite(!isFavorite)}
            className={`flex items-center gap-2 rounded-xl border-[3px] border-black px-5 py-2.5 font-black uppercase text-[9px] tracking-widest transition md:text-[10px] ${
              isFavorite ? "border-red-600 bg-red-600 text-white shadow-[4px_4px_0_0_#000]" : "bg-white text-black shadow-[4px_4px_0_0_rgba(0,0,0,1)] hover:border-[#FFD100]"
            }`}
          >
            {isFavorite ? t("navigation.favoriteSaved") : t("navigation.favoriteAdd")}
          </button>
        </div>

        <div className="mb-14 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-10 xl:gap-12">
          <div className="space-y-6 lg:col-span-8">
            <div className="space-y-4">
              {displayImages.length > 0 ? (
              <button
                type="button"
                onClick={() => setImageLightboxOpen(true)}
                className="group relative h-[300px] w-full cursor-pointer overflow-hidden rounded-[2rem] border-[3px] border-black bg-[#F5F1E8] text-left shadow-[10px_10px_0_0_#FFD100] transition hover:border-[#FFD100] md:h-[400px] lg:h-[450px]"
                aria-label={t("gallery.openLightbox")}
              >
                <ListingMedia
                  src={displayImages[currentImageIndex] ?? displayImages[0]}
                  alt={listingTitle || t("defaults.listingImageAlt")}
                  sizes="(max-width: 768px) 100vw, (max-width: 1200px) 70vw, 900px"
                  priority
                  containerAspect={16 / 9}
                  className="absolute inset-0"
                  imgClassName="transition-transform duration-500 group-hover:scale-[1.02]"
                />
                {isAuctionDetail ? (
                  <div className="pointer-events-none absolute left-4 top-4 rounded-lg border-2 border-black bg-black px-3 py-1.5 text-[9px] font-black uppercase tracking-widest text-[#FFD100]">
                    {t("strategyBadge.auction")}
                  </div>
                ) : null}
                <div className="pointer-events-none absolute bottom-3 left-1/2 max-w-[90%] -translate-x-1/2 rounded-lg bg-black/65 px-3 py-1.5 text-center text-[9px] font-bold uppercase tracking-wide text-white">
                  {t("gallery.tapToEnlarge")}
                </div>
              </button>
              ) : (
                <div
                  className="flex h-[300px] w-full items-center justify-center rounded-[2rem] border-[3px] border-black bg-[#F5F1E8] px-6 text-center shadow-[10px_10px_0_0_#FFD100] md:h-[400px] lg:h-[450px]"
                  role="img"
                  aria-label={t("gallery.imagesUnavailable")}
                >
                  <p className="max-w-sm text-sm font-black uppercase italic tracking-wide text-neutral-700">
                    {t("gallery.imagesUnavailable")}
                  </p>
                </div>
              )}

              {displayImages.length > 1 && (
                <div className="grid grid-cols-4 gap-3 md:gap-4">
                  {displayImages.map((img: string, index: number) => (
                    <button
                      key={index}
                      type="button"
                      onClick={() => setCurrentImageIndex(index)}
                      aria-label={t("gallery.selectImage", {
                        index: index + 1,
                        total: displayImages.length,
                      })}
                      aria-current={currentImageIndex === index ? "true" : undefined}
                      className={`relative h-16 w-full overflow-hidden rounded-xl border-[3px] transition-all md:h-20 lg:h-24 ${
                        currentImageIndex === index
                          ? "scale-[1.02] border-[#FFD100] opacity-100 shadow-[4px_4px_0_0_#000]"
                          : "border-black opacity-70 hover:opacity-100"
                      }`}
                    >
                      <ListingMedia
                        src={img}
                        alt={t("gallery.thumbnailAlt", { index: index + 1 })}
                        sizes="160px"
                        containerAspect={16 / 9}
                        className="absolute inset-0"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-black/70 bg-white px-2.5 py-0.5 text-[9px] font-black uppercase tracking-wider">
                  {adData.category}
                </span>
                <span className="text-[9px] font-bold uppercase tracking-widest text-neutral-500">
                  ID: {typeof adData.id === "string" ? adData.id.split("-")[0] : ""}
                </span>
              </div>
              {fm ? <FutureMobilityBadgePills fm={fm} /> : null}
              {readVerifiedQe(adData) ? <VerifiedQeBadge /> : null}
              <h1 className="text-[1.85rem] font-black uppercase italic leading-[1.02] tracking-tight text-black sm:text-3xl md:text-4xl lg:text-[2.75rem] lg:leading-[1.05]">
                {renderTitle(listingTitle)}
              </h1>
              {showSocialPromo ? (
                <div className="mt-3 space-y-2">
                  <SocialPromoPromise text={t("socialPromoBadge")} />
                  <Link
                    href="/pune-anunt"
                    className="inline-block max-w-full py-1 text-xs font-semibold leading-snug text-neutral-600 underline decoration-neutral-400 underline-offset-2 transition-colors hover:text-black hover:decoration-black focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black"
                  >
                    {t("socialPromoSellerCta")}
                  </Link>
                </div>
              ) : null}
              {fm ? <FutureMobilityAvailabilityLine fm={fm} /> : null}
            </div>

            <ListingKeyFactsStrip
              facts={keyFacts}
              title={t("detailV2.keyFacts.title")}
              compactSummaryLabel={t("detailV2.keyFacts.compactSummary")}
            />

            <div className="lg:hidden">{renderConversionPanel()}</div>

            {fm ? <FutureMobilityVideoSection fm={fm} /> : null}

            <div className="rounded-[2rem] border-[3px] border-black bg-white p-6 shadow-[8px_8px_0_0_rgba(0,0,0,0.12)] md:p-10 md:shadow-[10px_10px_0_0_#FFD100]">
              {isAuctionDetail && (
                <div className="mb-6 space-y-2 rounded-xl border border-black/15 bg-[#FFFEF6] p-4">
                  <h2 className="border-b border-black/15 pb-2 text-[11px] font-black uppercase tracking-widest text-black">
                    {t("auction.title")}
                  </h2>
                  {auctionOffersReceived ? (
                    <p className="text-xs font-semibold leading-snug text-neutral-900">{auctionOffersReceived}</p>
                  ) : (
                    <p className="text-xs font-semibold leading-snug text-neutral-900">
                      {t("auction.beFirstOffer")}
                    </p>
                  )}
                  {auctionHighest ? (
                    <p className="text-xs font-semibold leading-snug text-neutral-900">{auctionHighest}</p>
                  ) : null}
                  {auctionFereastra ? (
                    <p className="text-[10px] font-bold uppercase tracking-wide text-neutral-800">
                      {auctionFereastra}
                    </p>
                  ) : null}
                  <p className="border-t border-black/15 pt-2 text-[11px] font-medium leading-relaxed text-neutral-700">
                    {t("auction.disclaimer")}
                  </p>
                </div>
              )}

              {fm ? <FutureMobilitySections fm={fm} /> : renderTechnicalDetails()}

              <div className="mt-6 flex flex-wrap gap-2">
                {trustKycChipLabel ? (
                  <button
                    type="button"
                    onClick={() => setActiveModal("verified")}
                    className="flex items-center gap-1.5 rounded-lg border border-black/80 bg-black px-3 py-1.5 text-[9px] font-black uppercase tracking-wider text-[#FFD100] transition hover:brightness-110"
                  >
                    <span className="leading-tight text-left normal-case">{trustKycChipLabel}</span>
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setActiveModal("docs")}
                  className="flex items-center gap-1.5 rounded-lg border border-black/60 bg-white px-3 py-1.5 text-[9px] font-black uppercase tracking-wider transition hover:bg-[#FFD100]/70"
                >
                  {t("trust.documentFile")}
                </button>
                {showLiquidityScore ? (
                  <button
                    type="button"
                    onClick={() => setActiveModal("ai-score")}
                    className="flex items-center gap-1.5 rounded-lg border border-black/60 bg-[#FFD100] px-3 py-1.5 text-[9px] font-black uppercase tracking-wider transition hover:brightness-105"
                  >
                    {t("trust.liquidityScore", { score: Number(adData.deal_score) })}
                  </button>
                ) : null}
              </div>

              <div className="mt-8 border-t border-black/15 pt-6">
                <h2 className="mb-3 text-lg font-black uppercase italic tracking-tight md:text-xl">
                  {t("about.title")}{" "}
                  <span className="text-neutral-500">{t("about.titleHighlight")}</span>
                </h2>
                <p className="max-w-3xl whitespace-pre-wrap break-words text-sm font-medium italic leading-relaxed text-neutral-800 md:text-base">
                  {normalizeListingDescription(listingDescription)}
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-4">
            <div className="sticky top-24 space-y-6">
              <div className="hidden lg:block">{renderConversionPanel()}</div>

              {adData.user_id &&
                (showPremiumSeller ? (
                  <PremiumSellerCard
                    listingId={adData.id}
                    sellerProfile={sellerProfile}
                    activeListingCount={displayedActiveListingCount}
                    sellerMemberSince={sellerMemberSince}
                    category={adData.category ?? null}
                    details={adData.details}
                  />
                ) : (
                  <SellerAboutCard
                    sellerProfile={sellerProfile}
                    displayNameFallback={t("defaults.sellerName")}
                    activeListingCount={displayedActiveListingCount}
                    memberSince={sellerMemberSince}
                  />
                ))}

              {fm ? <FutureMobilityDealerCard fm={fm} /> : null}

              {canShowShareKit && socialKit && (
                <div className="rounded-[2rem] border-[3px] border-black bg-[#FFFEF7] p-6 shadow-[8px_8px_0_0_rgba(0,0,0,0.65)]">
                  <h3 className="mb-2 text-sm font-black uppercase italic tracking-tight text-black">
                    {t("share.title")}
                  </h3>
                  <p className="mb-5 text-xs font-medium leading-relaxed text-neutral-700">
                    {t("share.description")}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {canQuickShare && (
                      <button
                        type="button"
                        onClick={() => void quickShare()}
                        aria-label={t("share.quickShareAria")}
                        className="col-span-2 rounded-xl border-2 border-black bg-[#FFD100] px-3 py-2 text-[10px] font-black uppercase tracking-wider text-black hover:brightness-105"
                      >
                        {t("share.quickShare")}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void copyShareText("link", socialKit.utm.hq)}
                      aria-label={t("share.copyLinkAria")}
                      className="rounded-xl border-2 border-black bg-white px-3 py-2 text-[10px] font-black uppercase tracking-wider hover:bg-[#FFD100]/60"
                    >
                      {t("share.copyLink")}
                    </button>
                    <button
                      type="button"
                      onClick={() => void copyShareText("whatsapp", socialKit.whatsappMessage)}
                      aria-label={t("share.whatsappAria")}
                      className="rounded-xl border-2 border-black bg-white px-3 py-2 text-[10px] font-black uppercase tracking-wider hover:bg-[#FFD100]/60"
                    >
                      {t("share.whatsapp")}
                    </button>
                    <button
                      type="button"
                      onClick={() => void copyShareText("telegram", socialKit.telegramMessage)}
                      aria-label={t("share.telegramAria")}
                      className="rounded-xl border-2 border-black bg-white px-3 py-2 text-[10px] font-black uppercase tracking-wider hover:bg-[#FFD100]/60"
                    >
                      {t("share.telegram")}
                    </button>
                    <button
                      type="button"
                      onClick={() => void copyShareText("x", socialKit.xPost)}
                      aria-label={t("share.xAria")}
                      className="rounded-xl border-2 border-black bg-white px-3 py-2 text-[10px] font-black uppercase tracking-wider hover:bg-[#FFD100]/60"
                    >
                      {t("share.x")}
                    </button>
                    <button
                      type="button"
                      onClick={() => void copyShareText("linkedin", socialKit.linkedinPost)}
                      aria-label={t("share.linkedinAria")}
                      className="rounded-xl border-2 border-black bg-white px-3 py-2 text-[10px] font-black uppercase tracking-wider hover:bg-[#FFD100]/60"
                    >
                      {t("share.linkedin")}
                    </button>
                    <button
                      type="button"
                      onClick={() => void copyShareText("instagram", socialKit.instagramCaption)}
                      aria-label={t("share.instagramAria")}
                      className="rounded-xl border-2 border-black bg-white px-3 py-2 text-[10px] font-black uppercase tracking-wider hover:bg-[#FFD100]/60"
                    >
                      {t("share.instagram")}
                    </button>
                  </div>
                  {shareCopiedKey && (
                    <p className="mt-3 text-xs font-semibold text-neutral-700">{t("share.copied")}</p>
                  )}
                  {shareFallbackText && (
                    <textarea
                      readOnly
                      value={shareFallbackText}
                      className="mt-3 h-28 w-full rounded-xl border-2 border-black bg-white p-2 text-xs font-medium text-neutral-700"
                    />
                  )}
                </div>
              )}

              <div className="rounded-[2rem] border-[3px] border-dashed border-black/30 bg-white/90 p-5 text-center shadow-[4px_4px_0_0_rgba(0,0,0,0.06)]">
                <p className="text-xs font-medium leading-relaxed text-neutral-600">
                  {t("seller.transactionHistory")}
                </p>
              </div>
            </div>
          </div>
        </div>

        {adData.user_id && (
          <section className="mb-16 border-t-[3px] border-black pt-12 md:pt-16">
            <h2 className="mb-8 text-2xl font-black uppercase italic tracking-tighter md:text-3xl">
              {t("sections.otherSellerTitle")}{" "}
              <span className="text-[#FFD100]">{t("sections.otherSellerHighlight")}</span>
            </h2>
            {sellerOtherListings.length > 0 ? (
              <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-3">
                {sellerOtherListings.map((item) => {
                  const st = normalizeSaleType(item.sale_strategy);
                  return (
                  <AdCard
                    key={item.id}
                    cryptoAccepted={listingAcceptsCrypto(item)}
                    catalogOffer={isCatalogOffer(item.listing_kind)}
                    verifiedQe={readVerifiedQe(item)}
                    id={item.id}
                    title={item.title || ""}
                    image={item.images?.[0] || ""}
                    {...adCardPricingProps(item, getNumberLocale(locale))}
                    type={st}
                    location={listingLocationLabelFromUnknown(item.details)}
                    extraBadges={fmBadgeLabelsForCard(item.details)}
                    {...(st === "auction"
                      ? {
                          offerCount: parseListingOfferCount(item.offer_count),
                          highestOffer: item.highest_offer ?? null,
                          expiresAt:
                            typeof item.expires_at === "string" ? item.expires_at : null,
                        }
                      : {})}
                  />
                );
                })}
              </div>
            ) : (
              <p className="text-sm font-medium text-neutral-600">
                {t("sections.onlyListing")}
              </p>
            )}
          </section>
        )}

        <section className="border-t-[3px] border-black pt-12 md:pt-16">
          <h2 className="mb-8 text-2xl font-black uppercase italic tracking-tighter md:text-3xl">
            {t("sections.similarTitle")}{" "}
            <span className="text-[#FFD100]">{t("sections.similarHighlight")}</span>
          </h2>

          {similarAds.length > 0 ? (
            <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-3">
              {similarAds.map((item) => {
                const st = normalizeSaleType(item.sale_strategy);
                return (
                <AdCard
                  key={item.id}
                  cryptoAccepted={listingAcceptsCrypto(item)}
                  catalogOffer={isCatalogOffer(item.listing_kind)}
                  verifiedQe={readVerifiedQe(item)}
                  id={item.id}
                  title={item.title || ""}
                  image={item.images?.[0] || ""}
                  {...adCardPricingProps(item, getNumberLocale(locale))}
                  type={st}
                  location={listingLocationLabelFromUnknown(item.details)}
                  extraBadges={fmBadgeLabelsForCard(item.details)}
                  {...(st === "auction"
                    ? {
                        offerCount: parseListingOfferCount(item.offer_count),
                        highestOffer: item.highest_offer ?? null,
                        expiresAt:
                          typeof item.expires_at === "string" ? item.expires_at : null,
                      }
                    : {})}
                />
              );
              })}
            </div>
          ) : (
            <div className="rounded-[2rem] border-[3px] border-dashed border-black/35 bg-white p-10 text-center">
              <p className="font-bold text-neutral-500">
                {t("sections.noSimilar", { category: adData.category ?? "" })}
              </p>
            </div>
          )}
        </section>

        {activeModal ? (
          <ListingModals
            activeModal={activeModal}
            onClose={() => setActiveModal(null)}
            adData={adData}
            sellerProfile={sellerProfile}
            acceptSuccess={acceptSuccess}
            acceptActionMessage={acceptActionMessage}
            acceptPhone={acceptPhone}
            acceptEmail={acceptEmail}
            isAccepting={isAccepting}
            onAcceptPhoneChange={setAcceptPhone}
            onAcceptEmailChange={setAcceptEmail}
            onSubmitAccept={() => void submitAcceptExitPrice()}
            onAcceptSuccessClose={() => {
              setActiveModal(null);
              setAcceptSuccess(false);
            }}
            offerSuccess={offerSuccess}
            offerActionMessage={offerActionMessage}
            buyerPhone={buyerPhone}
            buyerEmail={buyerEmail}
            offerMessage={offerMessage}
            offerHeardFrom={offerHeardFrom}
            onOfferHeardFromChange={setOfferHeardFrom}
            offerPrice={offerPrice}
            minOffer={minOffer}
            maxOffer={maxOffer}
            offerStep={offerStep}
            isSubmittingOffer={isSubmittingOffer}
            onBuyerPhoneChange={setBuyerPhone}
            onBuyerEmailChange={setBuyerEmail}
            onOfferMessageChange={setOfferMessage}
            onOfferPriceChange={setOfferPrice}
            onSubmitOffer={() => void submitListingOffer()}
            onOfferSuccessClose={() => {
              setActiveModal(null);
              setOfferSuccess(false);
            }}
            clampOfferPrice={clampOfferPrice}
            inquirySuccess={inquirySuccess}
            inquiryActionMessage={inquiryActionMessage}
            inquiryPhone={inquiryPhone}
            inquiryMessage={inquiryMessage}
            inquiryConsent={inquiryConsent}
            isSubmittingInquiry={isSubmittingInquiry}
            onInquiryPhoneChange={setInquiryPhone}
            onInquiryMessageChange={setInquiryMessage}
            onInquiryConsentChange={setInquiryConsent}
            onSubmitInquiry={() => void submitListingInquiry()}
            onInquirySuccessClose={() => {
              setActiveModal(null);
              setInquirySuccess(false);
            }}
          />
        ) : null}
        {viewingOpen ? (
          <ViewingRequestModal
            title={listingTitle.trim() || t("meta.listingFallback")}
            name={viewingName}
            phone={viewingPhone}
            slot={viewingSlot}
            message={viewingMessage}
            consent={viewingConsent}
            success={viewingSuccess}
            submitting={isSubmittingViewing}
            actionMessage={viewingActionMessage}
            onNameChange={setViewingName}
            onPhoneChange={setViewingPhone}
            onSlotChange={setViewingSlot}
            onMessageChange={setViewingMessage}
            onConsentChange={setViewingConsent}
            onSubmit={() => void submitViewingRequest()}
            onClose={() => setViewingOpen(false)}
            onSuccessClose={() => {
              setViewingOpen(false);
              setViewingSuccess(false);
            }}
          />
        ) : null}
        {scheduleLeadOpen ? (
          <ViewingRequestModal
            title={listingTitle.trim() || t("meta.listingFallback")}
            name={scheduleName}
            phone={schedulePhone}
            slot={scheduleSlot}
            message={scheduleMessage}
            consent={scheduleConsent}
            success={scheduleLeadSuccess}
            submitting={isSubmittingScheduleLead}
            actionMessage={scheduleLeadActionMessage}
            showExactSchedule
            exactDate={scheduleDate}
            exactTime={scheduleTime}
            reference={scheduleLeadRef}
            onNameChange={setScheduleName}
            onPhoneChange={setSchedulePhone}
            onSlotChange={onScheduleSlotChange}
            onExactDateChange={onScheduleDateChange}
            onExactTimeChange={setScheduleTime}
            onMessageChange={setScheduleMessage}
            onConsentChange={setScheduleConsent}
            onSubmit={() => void submitScheduleLead()}
            onClose={() => setScheduleLeadOpen(false)}
            onSuccessClose={() => {
              setScheduleLeadOpen(false);
              setScheduleLeadSuccess(false);
              setScheduleLeadRef(null);
            }}
          />
        ) : null}
      </div>

      {showMobileCta ? (
        <StickyContactBar
          listingId={adData.id}
          listingTitle={listingTitle.trim() || t("meta.listingFallback")}
          exitPrice={isValidPrice(adData.exit_price) ? Number(adData.exit_price) : null}
          locale={locale}
          offerLabel={primaryOfferLabel}
          offerAriaLabel={offerAriaLabel}
          whatsappLabel={t("premiumSeller.whatsapp")}
          whatsappAriaLabel={t("mobileCta.whatsappAria")}
          barLabel={t("mobileCta.label")}
          scheduleLabel={t("detailV2.cta.primaryScheduleViewing")}
          scheduleSubtitle={
            scheduleTestDrive ? t("detailV2.cta.scheduleViewingTestDrive") : undefined
          }
          scheduleAriaLabel={t("mobileCta.scheduleViewingAria")}
          onScheduleViewing={() => {
            trackEvent("click_schedule_viewing_lead", {
              listing_id: adData.id,
              category: adData.category || "unknown",
              interaction_source: "mobile_sticky_bar",
            });
            openScheduleLeadModal();
          }}
          suspended={
            Boolean(activeModal) ||
            viewingOpen ||
            scheduleLeadOpen ||
            financingModalOpen ||
            imageLightboxOpen ||
            showAuthModal
          }
          onMakeOffer={onMobileMakeOffer}
        />
      ) : null}

      {financingModalOpen && financingVehiclePrice ? (
        <FinancingCalculatorModal
          open={financingModalOpen}
          onClose={() => setFinancingModalOpen(false)}
          listingId={adData.id}
          vehiclePrice={financingVehiclePrice}
        />
      ) : null}

      {imageLightboxOpen ? (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center bg-black/92 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={t("gallery.lightboxTitle")}
          onClick={() => setImageLightboxOpen(false)}
        >
          <button
            type="button"
            className="absolute left-3 top-3 z-[210] flex h-11 w-11 items-center justify-center rounded-full border-2 border-white bg-black text-xl font-black text-white transition hover:bg-[#FFD100] hover:text-black"
            onClick={(e) => {
              e.stopPropagation();
              setImageLightboxOpen(false);
            }}
            aria-label={t("gallery.close")}
          >
            ✕
          </button>

          {displayImages.length > 1 ? (
            <>
              <button
                type="button"
                className="absolute left-1 top-1/2 z-[210] -translate-y-1/2 rounded-full border-2 border-white bg-black/85 px-3 py-2 text-sm font-black text-white transition hover:bg-[#FFD100] hover:text-black md:left-4"
                onClick={(e) => {
                  e.stopPropagation();
                  setCurrentImageIndex((i) => (i - 1 + displayImages.length) % displayImages.length);
                }}
                aria-label={t("gallery.previousImage")}
              >
                ←
              </button>
              <button
                type="button"
                className="absolute right-1 top-1/2 z-[210] -translate-y-1/2 rounded-full border-2 border-white bg-black/85 px-3 py-2 text-sm font-black text-white transition hover:bg-[#FFD100] hover:text-black md:right-4"
                onClick={(e) => {
                  e.stopPropagation();
                  setCurrentImageIndex((i) => (i + 1) % displayImages.length);
                }}
                aria-label={t("gallery.nextImage")}
              >
                →
              </button>
            </>
          ) : null}

          <div
            className="relative h-[min(85vh,920px)] w-full max-w-6xl"
            onClick={(e) => e.stopPropagation()}
          >
            {displayImages[currentImageIndex] ? (
            <Image
              src={canonicalListingImageSrc(displayImages[currentImageIndex])}
              alt={listingTitle || t("defaults.listingImageAlt")}
              fill
              className="object-contain"
              sizes="100vw"
              priority
            />
            ) : (
              <p className="flex h-full items-center justify-center text-center text-sm font-black uppercase italic text-white">
                {t("gallery.imagesUnavailable")}
              </p>
            )}
          </div>

          <p className="pointer-events-none absolute bottom-3 left-0 right-0 px-4 text-center text-[10px] font-semibold uppercase tracking-wide text-white/75">
            {t("gallery.lightboxHint")}
          </p>
        </div>
      ) : null}

      <AuthModal
        isOpen={showAuthModal}
        onClose={() => setShowAuthModal(false)}
        nextPath={`/anunt/${adData.id}`}
      />
    </div>
  );
}

