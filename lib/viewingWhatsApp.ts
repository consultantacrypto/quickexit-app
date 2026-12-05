/**
 * WhatsApp viewing reference and the prefilled message.
 * The phone comes from the wa.me link already used on listings.
 * No number is written here. The message has no UTM and no partner name.
 */

import { randomInt } from "node:crypto";
import { configuredWhatsAppPhone } from "@/lib/listingWhatsApp";
import { premiumSellerConfig } from "@/lib/premiumSeller";
import {
  LISTING_TRAFFIC_UTM_KEYS,
  sanitizeListingUtmValue,
  type ListingTrafficUtm,
} from "@/lib/listingTraffic";

/** Crockford base32 without 0, O, I, L, or U. U is outside the public regex. */
export const VIEWING_REF_ALPHABET = "123456789ABCDEFGHJKMNPQRSTVWXYZ";

export const VIEWING_REF_PATTERN = /^QE-[0-9A-HJKMNP-TV-Z]{6}$/;

export const VIEWING_REF_RE = /\bQE-[0-9A-HJKMNP-TV-Z]{6}\b/;

export const VIEWING_WHATSAPP_EVENT = "viewing_whatsapp_click" as const;

export const VIEWING_REF_ATTEMPTS = 5;

const RO_LINES = [
  "Bună! Aș vrea să programez o vizionare pe QuickExit.",
  "",
  "Anunț: {title}",
  "ID: {listingId}",
  "Ref: {ref}",
  "",
  "Interval preferat (azi / mâine / săptămâna asta):",
  "",
] as const;

const EN_LINES = [
  "Hi! I'd like to schedule a viewing on QuickExit.",
  "",
  "Listing: {title}",
  "ID: {listingId}",
  "Ref: {ref}",
  "",
  "Preferred time (today / tomorrow / this week):",
  "",
] as const;

export type ViewingLocale = "ro" | "en";

export function isViewingRefCode(value: unknown): value is string {
  return typeof value === "string" && VIEWING_REF_PATTERN.test(value);
}

export function generateViewingRefCode(
  randomIndex: (max: number) => number = (max) => randomInt(0, max),
): string {
  let body = "";
  for (let i = 0; i < 6; i += 1) {
    const raw = randomIndex(VIEWING_REF_ALPHABET.length);
    const index = ((raw % VIEWING_REF_ALPHABET.length) + VIEWING_REF_ALPHABET.length) % VIEWING_REF_ALPHABET.length;
    body += VIEWING_REF_ALPHABET[index];
  }
  return `QE-${body}`;
}

/** Public title already redacted by the caller. URLs and utm tokens are removed. */
export function viewingMessageTitle(title: string, locale: ViewingLocale): string {
  const cleaned = title
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/\butm_[a-z0-9_]+/gi, " ")
    .replace(/[\u0000-\u001f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 180);
  if (!cleaned) return locale === "en" ? "QuickExit listing" : "Anunț QuickExit";
  return cleaned;
}

export function buildViewingWhatsAppMessage(input: {
  locale: ViewingLocale;
  title: string;
  listingId: string;
  ref: string;
}): string {
  const lines = input.locale === "en" ? EN_LINES : RO_LINES;
  return lines
    .map((line) =>
      line
        .replaceAll("{title}", input.title)
        .replaceAll("{listingId}", input.listingId)
        .replaceAll("{ref}", input.ref),
    )
    .join("\n");
}

export function buildViewingWhatsAppHref(
  message: string,
  whatsappUrl: string = premiumSellerConfig.whatsappUrl,
): string | null {
  const phone = configuredWhatsAppPhone(whatsappUrl);
  if (!phone || !message) return null;
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}

export function sanitizeViewingUtm(raw: unknown): ListingTrafficUtm | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const source = raw as Record<string, unknown>;
  const out: ListingTrafficUtm = {};
  for (const key of LISTING_TRAFFIC_UTM_KEYS) {
    const value = sanitizeListingUtmValue(source[key]);
    if (value) out[key] = value;
  }
  return LISTING_TRAFFIC_UTM_KEYS.some((key) => out[key]) ? out : null;
}

export function sanitizeViewingHeardFrom(raw: unknown): string | null {
  return sanitizeListingUtmValue(raw) ?? null;
}
