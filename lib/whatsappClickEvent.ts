"use client";

/**
 * One GA4 event for every WhatsApp contact click on a listing: `whatsapp_click`.
 * The older per-placement events (click_listing_whatsapp, click_premium_seller_whatsapp,
 * click_schedule_viewing_whatsapp) stay unchanged; `whatsapp_click` is the single event
 * to mark as a GA4 key event. Sent through trackEvent, so it respects analytics consent.
 * Params carry no phone number and no listing id.
 */

import { trackEvent } from "@/lib/analytics";

export const WHATSAPP_CLICK_EVENT = "whatsapp_click" as const;

export type WhatsAppPlacement =
  | "sidebar"
  | "mobile_sticky_bar"
  | "schedule_viewing"
  | "listing_detail";

export function trackWhatsAppClickGa4(placement: WhatsAppPlacement, locale?: string): void {
  try {
    const params: Record<string, string> = {
      contact_method: "whatsapp",
      placement,
    };
    if (locale === "ro" || locale === "en") params.locale = locale;
    trackEvent(WHATSAPP_CLICK_EVENT, params, { attributionMode: "utm_only" });
  } catch {
    // tracking must never block the WhatsApp link
  }
}
