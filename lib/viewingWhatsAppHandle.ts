/**
 * Creates one WhatsApp viewing lead, then the click event.
 * No outbound message, no CRM write, no IP and no personal data.
 */

import { INQUIRY_DEDUP_WINDOW_MS } from "@/lib/listingInquiry";
import { LISTING_TRAFFIC_DEDUP_MS } from "@/lib/listingTraffic";
import {
  VIEWING_REF_ATTEMPTS,
  VIEWING_WHATSAPP_EVENT,
  buildViewingWhatsAppHref,
  buildViewingWhatsAppMessage,
  generateViewingRefCode,
  isViewingRefCode,
  sanitizeViewingHeardFrom,
  sanitizeViewingUtm,
  viewingMessageTitle,
  type ViewingLocale,
} from "@/lib/viewingWhatsApp";

export type ViewingWhatsAppGate = {
  partner: boolean;
  inquirable: boolean;
  title: string;
};

export type ViewingInquiryInsert = {
  listing_id: string;
  inquiry_kind: "viewing";
  inquiry_channel: "whatsapp";
  ref_code: string;
  status: "new";
  buyer_id: null;
  buyer_phone: null;
  buyer_name: null;
  preferred_slot: null;
  message: null;
  utm: Record<string, string> | null;
  attribution_first: Record<string, string> | null;
  attribution_last: Record<string, string> | null;
  heard_from: string | null;
};

export type ViewingClickInsert = {
  event_type: typeof VIEWING_WHATSAPP_EVENT;
  conversion: null;
  session_id: string;
  path: string;
  listing_id: string;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  utm_content: string | null;
  utm_term: string | null;
  referrer: null;
};

export type ViewingWhatsAppResult =
  | { ok: true; ref: string; href: string; reused: boolean }
  | { ok: false; status: number; error_code: "listing_unavailable" | "persist_failed" };

type RecentRef = { ref: string | null; unavailable: boolean };

export function viewingUtmWithSession(
  utm: ReturnType<typeof sanitizeViewingUtm>,
  sessionId: string,
): Record<string, string> {
  return { ...(utm ?? {}), session_id: sessionId };
}

export function viewingClickInsert(input: {
  sessionId: string;
  path: string;
  listingId: string;
  utm: ReturnType<typeof sanitizeViewingUtm>;
}): ViewingClickInsert {
  return {
    event_type: VIEWING_WHATSAPP_EVENT,
    conversion: null,
    session_id: input.sessionId,
    path: input.path,
    listing_id: input.listingId,
    utm_source: input.utm?.utm_source ?? null,
    utm_medium: input.utm?.utm_medium ?? null,
    utm_campaign: input.utm?.utm_campaign ?? null,
    utm_content: input.utm?.utm_content ?? null,
    utm_term: input.utm?.utm_term ?? null,
    referrer: null,
  };
}

export function isViewingSchemaError(code: string | null | undefined): boolean {
  return code === "42703" || code === "23502" || code === "23514" || code === "PGRST204";
}

export async function prepareViewingWhatsApp(input: {
  listingId: string;
  locale: ViewingLocale;
  sessionId: string;
  path: string;
  utm: unknown;
  attributionFirst: unknown;
  attributionLast: unknown;
  heardFrom: unknown;
  gate: ViewingWhatsAppGate;
  writeAllowed: boolean;
  findRecentRef: (sessionId: string, listingId: string, sinceIso: string) => Promise<RecentRef>;
  insertInquiry: (
    row: ViewingInquiryInsert,
  ) => Promise<{ ok: true; ref: string } | { ok: false; code: string | null }>;
  hasRecentClick: (sessionId: string, path: string, sinceIso: string) => Promise<boolean>;
  insertClick: (row: ViewingClickInsert) => Promise<{ ok: boolean }>;
  now?: Date;
  randomIndex?: (max: number) => number;
  whatsappUrl?: string;
}): Promise<ViewingWhatsAppResult> {
  if (!input.writeAllowed) return { ok: false, status: 503, error_code: "persist_failed" };
  if (!input.gate.partner || !input.gate.inquirable) {
    return { ok: false, status: 404, error_code: "listing_unavailable" };
  }

  const now = input.now ?? new Date();
  const utm = sanitizeViewingUtm(input.utm);
  const attributionFirst = sanitizeViewingUtm(input.attributionFirst);
  const attributionLast = sanitizeViewingUtm(input.attributionLast);
  const heardFrom = sanitizeViewingHeardFrom(input.heardFrom);
  const title = viewingMessageTitle(input.gate.title, input.locale);

  let ref: string | null = null;
  let reused = false;
  try {
    const recent = await input.findRecentRef(
      input.sessionId,
      input.listingId,
      new Date(now.getTime() - INQUIRY_DEDUP_WINDOW_MS).toISOString(),
    );
    if (recent.unavailable) return { ok: false, status: 503, error_code: "persist_failed" };
    if (isViewingRefCode(recent.ref)) {
      ref = recent.ref;
      reused = true;
    }
  } catch {
    return { ok: false, status: 503, error_code: "persist_failed" };
  }

  if (!ref) {
    const storedUtm = viewingUtmWithSession(utm, input.sessionId);
    for (let attempt = 0; attempt < VIEWING_REF_ATTEMPTS; attempt += 1) {
      const nextRef = generateViewingRefCode(input.randomIndex);
      const row: ViewingInquiryInsert = {
        listing_id: input.listingId,
        inquiry_kind: "viewing",
        inquiry_channel: "whatsapp",
        ref_code: nextRef,
        status: "new",
        buyer_id: null,
        buyer_phone: null,
        buyer_name: null,
        preferred_slot: null,
        message: null,
        utm: storedUtm,
        attribution_first: attributionFirst,
        attribution_last: attributionLast,
        heard_from: heardFrom,
      };
      let inserted: { ok: true; ref: string } | { ok: false; code: string | null };
      try {
        inserted = await input.insertInquiry(row);
      } catch {
        return { ok: false, status: 503, error_code: "persist_failed" };
      }
      if (inserted.ok && isViewingRefCode(inserted.ref)) {
        ref = inserted.ref;
        break;
      }
      if (!inserted.ok && inserted.code === "23505") continue;
      if (!inserted.ok && isViewingSchemaError(inserted.code)) {
        return { ok: false, status: 503, error_code: "persist_failed" };
      }
      return { ok: false, status: 503, error_code: "persist_failed" };
    }
  }

  if (!isViewingRefCode(ref)) return { ok: false, status: 503, error_code: "persist_failed" };

  const message = buildViewingWhatsAppMessage({
    locale: input.locale,
    title,
    listingId: input.listingId,
    ref,
  });
  const href = buildViewingWhatsAppHref(message, input.whatsappUrl);
  if (!href) return { ok: false, status: 503, error_code: "persist_failed" };

  try {
    const sinceIso = new Date(now.getTime() - LISTING_TRAFFIC_DEDUP_MS).toISOString();
    const duplicate = await input.hasRecentClick(input.sessionId, input.path, sinceIso);
    if (!duplicate) {
      await input.insertClick(
        viewingClickInsert({
          sessionId: input.sessionId,
          path: input.path,
          listingId: input.listingId,
          utm,
        }),
      );
    }
  } catch {
    // The lead already has a ref. A measurement miss must not open a blind chat
    // and must not hide the ref. The caller still returns the href.
  }

  return { ok: true, ref, href, reused };
}
