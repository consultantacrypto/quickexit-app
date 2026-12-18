/**
 * Server-side listing visit signals. No cookies, no raw IP, no stored user agent,
 * no email. A daily hash is optional and only exists when a salt is configured.
 */

import {
  externalListingReferrerHost,
  normalizeListingTrafficSource,
  sanitizeListingReferrer,
  sanitizeListingUtmValue,
  type ListingTrafficUtmKey,
} from "@/lib/listingTraffic";

export const LISTING_SERVER_VISITS_FLAG = "LISTING_SERVER_VISITS_ENABLED";
export const LISTING_SERVER_VISITS_HASH_SALT = "LISTING_SERVER_VISITS_HASH_SALT";
export const LISTING_SERVER_VISITS_TIMEOUT_MS = 800;
export const LISTING_SERVER_VISITS_TABLE = "listing_server_visits";

export const LISTING_SERVER_VISIT_UTM_KEYS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
] as const satisfies readonly ListingTrafficUtmKey[];

export type ListingServerVisitUtmKey = (typeof LISTING_SERVER_VISIT_UTM_KEYS)[number];
export type ListingServerVisitBotClass = "crawler" | "preview" | "prefetch";
export type ListingServerVisitSuspectReason =
  | ListingServerVisitBotClass
  | "yt_no_referrer_publish_minute"
  | "yt_no_referrer_non_navigation";

export type ListingServerVisitRow = {
  path: string;
  listing_id: string;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  utm_content: string | null;
  has_referrer: boolean;
  referrer_host: string | null;
  bot_class: ListingServerVisitBotClass | null;
  suspect: boolean;
  suspect_reason: ListingServerVisitSuspectReason | null;
  visitor_day_hash: string | null;
};

const LISTING_PATH_RE = /^\/(ro|en)\/anunt\/([A-Za-z0-9_-]{1,80})$/;
const BUCHAREST = "Europe/Bucharest";

const PREVIEW_UA_TOKENS = [
  "facebookexternalhit",
  "facebot",
  "meta-externalagent",
  "meta-externalfetcher",
  "twitterbot",
  "linkedinbot",
  "slackbot",
  "slack-imgproxy",
  "discordbot",
  "whatsapp",
  "telegrambot",
  "pinterest",
  "redditbot",
  "embedly",
  "iframely",
  "quora link preview",
  "vkshare",
  "skypeuripreview",
  "bitlybot",
  "tumblr",
];

const CRAWLER_UA_TOKENS = [
  "googlebot",
  "adsbot-google",
  "mediapartners-google",
  "google-inspectiontool",
  "google-read-aloud",
  "storebot-google",
  "google-pagerenderer",
  "bingbot",
  "bingpreview",
  "duckduckbot",
  "baiduspider",
  "yandexbot",
  "applebot",
  "slurp",
  "semrushbot",
  "ahrefsbot",
  "mj12bot",
  "petalbot",
  "bytespider",
  "gptbot",
  "oai-searchbot",
  "chatgpt-user",
  "claudebot",
  "anthropic-ai",
  "amazonbot",
  "ccbot",
  "ia_archiver",
  "archive.org_bot",
  "chrome-lighthouse",
  "pagespeed",
  "gtmetrix",
  "pingdom",
  "headlesschrome",
  "phantomjs",
];

const GENERIC_CRAWLER_RE = /\b(bot|spider|crawler)\b|bot\//i;

export function listingServerVisitsEnabled(value: string | null | undefined): boolean {
  return value === "1";
}

export function shouldRecordListingServerVisit(input: {
  enabled: boolean;
  method: string;
  pathname: string;
  status: number;
}): boolean {
  if (!input.enabled) return false;
  if (input.method.toUpperCase() !== "GET") return false;
  if (input.status >= 300 && input.status < 400) return false;
  return LISTING_PATH_RE.test(input.pathname);
}

export type ListingServerVisitRequest = {
  method: string;
  pathname: string;
  search: string;
  referrer: string | null;
  userAgent: string | null;
  purpose: string | null;
  xPurpose: string | null;
  secPurpose: string | null;
  secFetchMode: string | null;
  secFetchDest: string | null;
  secFetchUser: string | null;
  nextRouterPrefetch: string | null;
  rsc: string | null;
  visitedAt: Date;
  publishedAt: Date | null;
  ipForHash: string | null;
  hashSalt: string | null;
};

export function parseListingServerVisitUtm(search: string): Partial<Record<ListingServerVisitUtmKey, string>> {
  const raw = search.startsWith("?") ? search.slice(1) : search;
  const params = new URLSearchParams(raw.slice(0, 2_000));
  const utm: Partial<Record<ListingServerVisitUtmKey, string>> = {};
  for (const key of LISTING_SERVER_VISIT_UTM_KEYS) {
    const value = sanitizeListingUtmValue(params.get(key));
    if (!value) continue;
    utm[key] = key === "utm_source" ? normalizeListingTrafficSource(value) : value;
  }
  return utm;
}

export function listingServerVisitReferrer(value: string | null | undefined): {
  hasReferrer: boolean;
  host: string | null;
} {
  const safe = sanitizeListingReferrer(value);
  if (!safe) return { hasReferrer: false, host: null };
  return { hasReferrer: true, host: externalListingReferrerHost(safe) };
}

function headerLooksLike(value: string | null | undefined, token: "preview" | "prefetch" | "prerender"): boolean {
  if (!value) return false;
  return value.toLowerCase().includes(token);
}

function uaIncludes(userAgent: string, tokens: readonly string[]): boolean {
  const haystack = userAgent.toLowerCase();
  return tokens.some((token) => haystack.includes(token));
}

export function classifyListingServerVisitBot(input: {
  userAgent: string | null;
  purpose: string | null;
  xPurpose: string | null;
  secPurpose: string | null;
  nextRouterPrefetch: string | null;
}): ListingServerVisitBotClass | null {
  const purposeHeaders = [input.purpose, input.xPurpose, input.secPurpose];
  if (
    input.nextRouterPrefetch === "1" ||
    purposeHeaders.some((value) => headerLooksLike(value, "prefetch") || headerLooksLike(value, "prerender"))
  ) {
    return "prefetch";
  }
  if (purposeHeaders.some((value) => headerLooksLike(value, "preview"))) return "preview";
  const ua = input.userAgent ?? "";
  if (!ua) return null;
  if (uaIncludes(ua, PREVIEW_UA_TOKENS)) return "preview";
  if (uaIncludes(ua, CRAWLER_UA_TOKENS) || GENERIC_CRAWLER_RE.test(ua)) return "crawler";
  return null;
}

export function isBrowserNavigation(input: {
  secFetchMode: string | null;
  secFetchDest: string | null;
  secFetchUser: string | null;
  rsc?: string | null;
}): boolean {
  if ((input.rsc ?? "").trim() === "1") return true;
  const mode = (input.secFetchMode ?? "").trim().toLowerCase();
  const dest = (input.secFetchDest ?? "").trim().toLowerCase();
  const user = (input.secFetchUser ?? "").trim().toLowerCase();
  if (mode === "navigate" && (dest === "" || dest === "document")) return true;
  return user === "?1" && mode === "navigate";
}

/** Bucharest wall-clock minute, so a publish at 14:00:44 matches a hit at 14:00:59. */
export function bucharestMinuteKey(value: Date): string | null {
  const time = value.getTime();
  if (!Number.isFinite(time)) return null;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: BUCHAREST,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(value);
  const pick = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  const key = `${pick("year")}-${pick("month")}-${pick("day")}T${pick("hour")}:${pick("minute")}`;
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(key) ? key : null;
}

export function bucharestDayKey(value: Date): string | null {
  const minute = bucharestMinuteKey(value);
  return minute ? minute.slice(0, 10) : null;
}

/**
 * The diagnostic cluster: utm_source=yt, empty referrer, same Bucharest minute
 * as the video publish time. Rows are marked, never dropped.
 * A missing publish time cannot satisfy this rule.
 */
export function isYtNoReferrerPublishMinute(input: {
  utmSource: string | null | undefined;
  hasReferrer: boolean;
  visitedAt: Date;
  publishedAt: Date | null;
}): boolean {
  if (input.hasReferrer || !input.publishedAt) return false;
  const source = input.utmSource ? normalizeListingTrafficSource(input.utmSource) : "";
  if (source.toLowerCase() !== "yt") return false;
  const visited = bucharestMinuteKey(input.visitedAt);
  const published = bucharestMinuteKey(input.publishedAt);
  return Boolean(visited && published && visited === published);
}

export function classifyListingServerVisit(input: {
  userAgent: string | null;
  purpose: string | null;
  xPurpose: string | null;
  secPurpose: string | null;
  secFetchMode: string | null;
  secFetchDest: string | null;
  secFetchUser: string | null;
  nextRouterPrefetch: string | null;
  rsc?: string | null;
  utmSource: string | null;
  hasReferrer: boolean;
  visitedAt: Date;
  publishedAt: Date | null;
}): {
  botClass: ListingServerVisitBotClass | null;
  suspect: boolean;
  suspectReason: ListingServerVisitSuspectReason | null;
} {
  const botClass = classifyListingServerVisitBot(input);
  if (
    isYtNoReferrerPublishMinute({
      utmSource: input.utmSource,
      hasReferrer: input.hasReferrer,
      visitedAt: input.visitedAt,
      publishedAt: input.publishedAt,
    })
  ) {
    return { botClass, suspect: true, suspectReason: "yt_no_referrer_publish_minute" };
  }
  if (botClass) return { botClass, suspect: true, suspectReason: botClass };
  const source = input.utmSource ? normalizeListingTrafficSource(input.utmSource).toLowerCase() : "";
  if (
    source === "yt" &&
    !input.hasReferrer &&
    !isBrowserNavigation({
      secFetchMode: input.secFetchMode,
      secFetchDest: input.secFetchDest,
      secFetchUser: input.secFetchUser,
      rsc: input.rsc,
    })
  ) {
    return { botClass: null, suspect: true, suspectReason: "yt_no_referrer_non_navigation" };
  }
  return { botClass: null, suspect: false, suspectReason: null };
}

export async function listingServerVisitDayHash(input: {
  salt: string | null | undefined;
  day: string | null;
  ip: string | null;
  userAgent: string | null;
}): Promise<string | null> {
  const salt = input.salt?.trim() ?? "";
  if (!salt || !input.day) return null;
  const material = `${salt}|${input.day}|${input.ip ?? ""}|${input.userAgent ?? ""}`;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(material));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function buildListingServerVisitRow(
  request: ListingServerVisitRequest,
): Promise<ListingServerVisitRow | null> {
  if (
    !shouldRecordListingServerVisit({
      enabled: true,
      method: request.method,
      pathname: request.pathname,
      status: 200,
    })
  ) {
    return null;
  }
  const match = LISTING_PATH_RE.exec(request.pathname);
  if (!match?.[1] || !match[2]) return null;
  const utm = parseListingServerVisitUtm(request.search);
  const referrer = listingServerVisitReferrer(request.referrer);
  const signals = classifyListingServerVisit({
    userAgent: request.userAgent,
    purpose: request.purpose,
    xPurpose: request.xPurpose,
    secPurpose: request.secPurpose,
    secFetchMode: request.secFetchMode,
    secFetchDest: request.secFetchDest,
    secFetchUser: request.secFetchUser,
    nextRouterPrefetch: request.nextRouterPrefetch,
    rsc: request.rsc,
    utmSource: utm.utm_source ?? null,
    hasReferrer: referrer.hasReferrer,
    visitedAt: request.visitedAt,
    publishedAt: request.publishedAt,
  });
  const visitorDayHash = await listingServerVisitDayHash({
    salt: request.hashSalt,
    day: bucharestDayKey(request.visitedAt),
    ip: request.ipForHash,
    userAgent: request.userAgent,
  });
  return {
    path: `/${match[1]}/anunt/${match[2]}`,
    listing_id: match[2],
    utm_source: utm.utm_source ?? null,
    utm_medium: utm.utm_medium ?? null,
    utm_campaign: utm.utm_campaign ?? null,
    utm_content: utm.utm_content ?? null,
    has_referrer: referrer.hasReferrer,
    referrer_host: referrer.host,
    bot_class: signals.botClass,
    suspect: signals.suspect,
    suspect_reason: signals.suspectReason,
    visitor_day_hash: visitorDayHash,
  };
}

export function isMissingListingServerVisitStore(
  code: string | null | undefined,
  message?: string | null,
): boolean {
  const normalized = String(code ?? "").toUpperCase();
  if (normalized === "42P01" || normalized === "PGRST205" || normalized === "PGRST204") return true;
  const text = String(message ?? "").toLowerCase();
  if (!text.includes(LISTING_SERVER_VISITS_TABLE)) return false;
  return (
    text.includes("does not exist") ||
    text.includes("schema cache") ||
    text.includes("could not find")
  );
}

export async function insertListingServerVisit(input: {
  row: ListingServerVisitRow;
  timeoutMs?: number;
  insert: (row: ListingServerVisitRow) => Promise<{ errorCode: string | null; message?: string | null }>;
}): Promise<"inserted" | "ignored" | "failed"> {
  const timeoutMs = input.timeoutMs ?? LISTING_SERVER_VISITS_TIMEOUT_MS;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const result = await Promise.race([
      input.insert(input.row),
      new Promise<{ errorCode: string | null; message: string | null }>((resolve) => {
        timer = setTimeout(() => resolve({ errorCode: "timeout", message: null }), timeoutMs);
      }),
    ]);
    if (result.errorCode === "timeout") return "ignored";
    if (!result.errorCode) return "inserted";
    if (isMissingListingServerVisitStore(result.errorCode, result.message)) return "ignored";
    return "failed";
  } catch {
    return "failed";
  } finally {
    if (timer) clearTimeout(timer);
  }
}
