"use client";

import { readConsentPreferences } from "@/lib/consentPreferences";
import { categoryLabelToTrackingKey } from "@/lib/evaluationTracking";

export const AMPLITUDE_API_KEY_ENV = "NEXT_PUBLIC_AMPLITUDE_API_KEY";
export const AMPLITUDE_SERVER_ZONE = "EU" as const;
export const AMPLITUDE_EU_INGEST_HOST = "api.eu.amplitude.com";

export const AMPLITUDE_EVENTS = {
  listingViewed: "listing_viewed",
  whatsappClick: "whatsapp_click",
  offerOpened: "offer_opened",
  offerSubmitted: "offer_submitted",
  checkoutStarted: "checkout_started",
  paymentSuccessPage: "payment_success_page",
} as const;

export type AmplitudeEventName =
  (typeof AMPLITUDE_EVENTS)[keyof typeof AMPLITUDE_EVENTS];

export type AmplitudeEventProps = Record<
  string,
  string | number | boolean | null | undefined
>;

const API_KEY_RE = /^[A-Za-z0-9]+$/;
const LISTING_ID_RE = /^[A-Za-z0-9_-]{1,80}$/;
const PII_KEY_RE =
  /(email|e-mail|phone|telefon|mobile|whatsapp|full[_-]?name|\bname\b|wallet|address|message|token|password|secret|session[_-]?id|buyer[_-]?)/i;
const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE_RE = /^\+?\d[\d\s().-]{8,}\d$/;
const PRICE_RANGE_RE = /^(unknown|\d+-\d+|\d+\+)$/;
const WALLET_RE = /^0x[a-fA-F0-9]{40}$/;
const WA_ME_HOSTS = new Set(["wa.me", "api.whatsapp.com", "www.whatsapp.com"]);

type AmplitudeSdk = typeof import("@amplitude/analytics-browser");

type QueuedEvent = {
  name: AmplitudeEventName;
  props: AmplitudeEventProps;
};

let sdk: AmplitudeSdk | null = null;
let initPromise: Promise<boolean> | null = null;
let initialized = false;
const queue: QueuedEvent[] = [];
let whatsappListenerAttached = false;

export function readAmplitudeApiKey(
  raw: string | undefined = process.env.NEXT_PUBLIC_AMPLITUDE_API_KEY,
): string | null {
  if (typeof raw !== "string") return null;
  const key = raw.trim();
  if (!key) return null;
  if (!API_KEY_RE.test(key)) return null;
  return key;
}

export function hasAmplitudeAnalyticsConsent(): boolean {
  return readConsentPreferences()?.analytics === true;
}

export function listingPriceRange(price: unknown): string {
  const n = typeof price === "number" ? price : Number(price);
  if (!Number.isFinite(n) || n <= 0) return "unknown";
  if (n < 1000) return "0-999";
  if (n < 5000) return "1000-4999";
  if (n < 10000) return "5000-9999";
  if (n < 25000) return "10000-24999";
  if (n < 50000) return "25000-49999";
  if (n < 100000) return "50000-99999";
  return "100000+";
}

export function listingCategoryKey(category: unknown): string {
  return categoryLabelToTrackingKey(String(category ?? ""));
}

export function sanitizeListingId(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const id = value.trim();
  if (!LISTING_ID_RE.test(id)) return undefined;
  return id;
}

export function listingIdFromPath(pathname: string | null | undefined): string | undefined {
  if (typeof pathname !== "string") return undefined;
  const match = pathname.match(/\/anunt\/([^/?#]+)/);
  return sanitizeListingId(match?.[1]);
}

function looksLikePiiValue(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (EMAIL_RE.test(trimmed)) return true;
  if (PRICE_RANGE_RE.test(trimmed)) return false;
  if (PHONE_RE.test(trimmed) && trimmed.replace(/\D/g, "").length >= 8) return true;
  if (WALLET_RE.test(trimmed)) return true;
  if (/wa\.me\/\d+/i.test(trimmed)) return true;
  return false;
}

export function sanitizeAmplitudeProps(
  props?: AmplitudeEventProps | null,
): AmplitudeEventProps {
  const out: AmplitudeEventProps = {};
  if (!props || typeof props !== "object") return out;
  for (const [key, value] of Object.entries(props)) {
    if (!key || PII_KEY_RE.test(key)) continue;
    if (value == null) continue;
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (!trimmed || looksLikePiiValue(trimmed)) continue;
      out[key] = trimmed.slice(0, 120);
      continue;
    }
    if (typeof value === "number") {
      if (!Number.isFinite(value)) continue;
      out[key] = value;
      continue;
    }
    if (typeof value === "boolean") {
      out[key] = value;
    }
  }
  return out;
}

export function isWhatsAppHref(href: string | null | undefined): boolean {
  if (typeof href !== "string" || !href.trim()) return false;
  try {
    const url = new URL(href, "https://www.quickexit.ro");
    return WA_ME_HOSTS.has(url.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function amplitudeCookiesAndStoragePresent(): boolean {
  if (typeof document === "undefined") return false;
  try {
    if (/(?:^|;\s*)(?:AMP_|amp_)/i.test(document.cookie || "")) return true;
  } catch {
    // ignore
  }
  try {
    for (const storage of [window.localStorage, window.sessionStorage]) {
      for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        if (key && /amplitude|^AMP_|^amp_/i.test(key)) return true;
      }
    }
  } catch {
    // ignore
  }
  return false;
}

function expireAmplitudeCookies(): void {
  if (typeof document === "undefined" || typeof window === "undefined") return;
  let names: string[] = [];
  try {
    names = (document.cookie || "")
      .split(";")
      .map((part) => part.trim().split("=")[0])
      .filter((name) => /^(AMP_|amp_)/i.test(name));
  } catch {
    names = [];
  }
  const host = window.location.hostname;
  for (const name of names) {
    const assignments = [
      `${name}=; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT`,
      `${name}=; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Domain=${host}`,
    ];
    for (const assignment of assignments) {
      try {
        document.cookie = assignment;
      } catch {
        // ignore
      }
    }
  }
}

function clearAmplitudeStorage(): void {
  if (typeof window === "undefined") return;
  for (const storage of [window.localStorage, window.sessionStorage]) {
    const keys: string[] = [];
    try {
      for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        if (key) keys.push(key);
      }
    } catch {
      continue;
    }
    for (const key of keys) {
      if (!/amplitude|^AMP_|^amp_/i.test(key)) continue;
      try {
        storage.removeItem(key);
      } catch {
        // ignore
      }
    }
  }
}

function flushQueue(): void {
  if (!sdk || !initialized) return;
  const pending = queue.splice(0);
  for (const item of pending) {
    try {
      sdk.track(item.name, item.props);
    } catch {
      // never crash the app
    }
  }
}

async function loadAndInit(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  const apiKey = readAmplitudeApiKey();
  if (!apiKey) return false;
  if (!hasAmplitudeAnalyticsConsent()) return false;
  if (initialized && sdk) {
    try {
      sdk.setOptOut(false);
    } catch {
      // ignore
    }
    return true;
  }

  try {
    const loaded = await import("@amplitude/analytics-browser");
    if (!hasAmplitudeAnalyticsConsent()) return false;
    sdk = loaded;
    await loaded.init(apiKey, {
      serverZone: AMPLITUDE_SERVER_ZONE,
      serverUrl: `https://${AMPLITUDE_EU_INGEST_HOST}/2/httpapi`,
      remoteConfig: { fetchRemoteConfig: false },
      fetchRemoteConfig: false,
      logLevel: loaded.Types.LogLevel.None,
      autocapture: {
        attribution: true,
        pageViews: { trackHistoryChanges: "pathOnly" },
        sessions: true,
        formInteractions: false,
        fileDownloads: false,
        pageUrlEnrichment: false,
        elementInteractions: false,
        frustrationInteractions: false,
        networkTracking: false,
        webVitals: false,
      },
    }).promise;
    loaded.setOptOut(false);
    initialized = true;
    flushQueue();
    return true;
  } catch {
    sdk = null;
    initialized = false;
    return false;
  }
}

export function initAmplitudeAfterConsent(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (!readAmplitudeApiKey()) return Promise.resolve(false);
  if (!hasAmplitudeAnalyticsConsent()) return Promise.resolve(false);
  if (!initPromise) {
    initPromise = loadAndInit().finally(() => {
      if (!initialized) initPromise = null;
    });
  }
  return initPromise;
}

export function disableAmplitude(): void {
  queue.length = 0;
  if (sdk && initialized) {
    try {
      sdk.setOptOut(true);
    } catch {
      // ignore
    }
  }
  expireAmplitudeCookies();
  clearAmplitudeStorage();
}

export function trackAmplitudeEvent(
  name: AmplitudeEventName,
  props?: AmplitudeEventProps,
): void {
  if (typeof window === "undefined") return;
  if (!readAmplitudeApiKey()) return;
  if (!hasAmplitudeAnalyticsConsent()) return;
  const clean = sanitizeAmplitudeProps(props);
  if (initialized && sdk) {
    try {
      sdk.track(name, clean);
    } catch {
      // never crash the app
    }
    return;
  }
  queue.push({ name, props: clean });
  void initAmplitudeAfterConsent();
}

export function trackListingViewed(input: {
  listingId: unknown;
  category: unknown;
  price: unknown;
}): void {
  const listingId = sanitizeListingId(
    typeof input.listingId === "string" ? input.listingId : String(input.listingId ?? ""),
  );
  trackAmplitudeEvent(AMPLITUDE_EVENTS.listingViewed, {
    listing_id: listingId,
    category: listingCategoryKey(input.category),
    price_range: listingPriceRange(input.price),
  });
}

export function trackWhatsAppClick(input?: {
  listingId?: unknown;
  interactionSource?: string;
}): void {
  trackAmplitudeEvent(AMPLITUDE_EVENTS.whatsappClick, {
    listing_id: sanitizeListingId(
      typeof input?.listingId === "string" ? input.listingId : undefined,
    ),
    interaction_source: input?.interactionSource,
    link_host: "wa.me",
  });
}

export function trackOfferOpened(input: {
  listingId: unknown;
  category: unknown;
  interactionSource?: string;
}): void {
  trackAmplitudeEvent(AMPLITUDE_EVENTS.offerOpened, {
    listing_id: sanitizeListingId(
      typeof input.listingId === "string" ? input.listingId : String(input.listingId ?? ""),
    ),
    category: listingCategoryKey(input.category),
    interaction_source: input.interactionSource,
  });
}

export function trackOfferSubmitted(input: {
  listingId: unknown;
  category: unknown;
  offerType?: string;
}): void {
  trackAmplitudeEvent(AMPLITUDE_EVENTS.offerSubmitted, {
    listing_id: sanitizeListingId(
      typeof input.listingId === "string" ? input.listingId : String(input.listingId ?? ""),
    ),
    category: listingCategoryKey(input.category),
    offer_type: input.offerType,
  });
}

export function trackCheckoutStarted(input: {
  checkoutType: "listing" | "demand" | "dealer";
  listingId?: unknown;
  category?: unknown;
  packageId?: string;
}): void {
  trackAmplitudeEvent(AMPLITUDE_EVENTS.checkoutStarted, {
    checkout_type: input.checkoutType,
    listing_id: sanitizeListingId(
      typeof input.listingId === "string" ? input.listingId : undefined,
    ),
    category: input.category != null ? listingCategoryKey(input.category) : undefined,
    package_id: input.packageId,
    payment_provider: "stripe",
  });
}

export function trackPaymentSuccessPage(input: {
  checkoutType: "listing" | "demand" | "dealer";
  listingId?: unknown;
}): void {
  trackAmplitudeEvent(AMPLITUDE_EVENTS.paymentSuccessPage, {
    checkout_type: input.checkoutType,
    listing_id: sanitizeListingId(
      typeof input.listingId === "string" ? input.listingId : undefined,
    ),
  });
}

function onWhatsAppClick(event: MouseEvent): void {
  try {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const anchor = target.closest("a[href]");
    if (!(anchor instanceof HTMLAnchorElement)) return;
    if (!isWhatsAppHref(anchor.href)) return;
    trackWhatsAppClick({
      listingId: listingIdFromPath(window.location.pathname),
      interactionSource: "wa_me_link",
    });
  } catch {
    // never crash the app
  }
}

export function attachWhatsAppClickListener(): void {
  if (typeof document === "undefined" || whatsappListenerAttached) return;
  document.addEventListener("click", onWhatsAppClick, true);
  whatsappListenerAttached = true;
}

export function detachWhatsAppClickListener(): void {
  if (typeof document === "undefined" || !whatsappListenerAttached) return;
  document.removeEventListener("click", onWhatsAppClick, true);
  whatsappListenerAttached = false;
}

export function amplitudeWasInitializedForTests(): boolean {
  return initialized;
}

export function resetAmplitudeStateForTests(): void {
  sdk = null;
  initPromise = null;
  initialized = false;
  queue.length = 0;
  detachWhatsAppClickListener();
}

export function amplitudeNeedsCleanupWithoutInit(): boolean {
  return amplitudeCookiesAndStoragePresent();
}
