/**
 * Schedule-a-viewing form fields for the new listing button.
 * The classic leave-a-number form still uses validateListingInquiryBody alone.
 * preferred_date is the exact day. preferred_slot stays the coarse bucket the
 * existing check allows (today / tomorrow / this_week). When a date is set,
 * the bucket is derived from it. A date after tomorrow is stored as this_week
 * plus the exact preferred_date. Future readers should prefer preferred_date.
 */

import type { ViewingSlot } from "@/lib/listingInquiry";

export const VIEWING_APPROVAL_PENDING = "pending_dani" as const;
export const VIEWING_APPROVAL_STATUSES = ["pending_dani", "approved", "rejected"] as const;
export type ViewingApprovalStatus = (typeof VIEWING_APPROVAL_STATUSES)[number];

export const VIEWING_SCHEDULE_HORIZON_DAYS = 180;
const BUCHAREST = "Europe/Bucharest";
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const HH_MM = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function bucharestISODate(now = new Date(), offsetDays = 0): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: BUCHAREST,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  const day = Number(parts.find((part) => part.type === "day")?.value);
  const shifted = new Date(Date.UTC(year, month - 1, day + offsetDays));
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const d = String(shifted.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function isPreferredDate(value: unknown): value is string {
  if (typeof value !== "string" || !ISO_DATE.test(value)) return false;
  const match = ISO_DATE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = new Date(Date.UTC(year, month - 1, day));
  return (
    utc.getUTCFullYear() === year &&
    utc.getUTCMonth() === month - 1 &&
    utc.getUTCDate() === day
  );
}

export function isPreferredTime(value: unknown): value is string {
  return typeof value === "string" && HH_MM.test(value);
}

/** Coarse bucket for the existing preferred_slot check. Null when the date is in the past or not a date. */
export function slotForPreferredDate(date: string, now = new Date()): ViewingSlot | null {
  if (!isPreferredDate(date)) return null;
  const today = bucharestISODate(now, 0);
  const tomorrow = bucharestISODate(now, 1);
  if (date < today) return null;
  if (date === today) return "today";
  if (date === tomorrow) return "tomorrow";
  return "this_week";
}

export function listingCategoryIsAuto(category: unknown): boolean {
  return String(category ?? "").toLowerCase().includes("auto");
}

export type ViewingScheduleFields =
  | { ok: true; preferredDate: string | null; preferredTime: string | null }
  | { ok: false; error_code: "invalid_date" | "invalid_time" };

export function parseViewingScheduleFields(
  body: Record<string, unknown>,
  now = new Date(),
): ViewingScheduleFields {
  const rawDate = body.preferred_date;
  const rawTime = body.preferred_time;
  let preferredDate: string | null = null;
  let preferredTime: string | null = null;

  if (rawDate != null && rawDate !== "") {
    if (!isPreferredDate(rawDate)) return { ok: false, error_code: "invalid_date" };
    const today = bucharestISODate(now, 0);
    const last = bucharestISODate(now, VIEWING_SCHEDULE_HORIZON_DAYS);
    if (rawDate < today || rawDate > last) return { ok: false, error_code: "invalid_date" };
    preferredDate = rawDate;
  }

  if (rawTime != null && rawTime !== "") {
    if (!isPreferredTime(rawTime)) return { ok: false, error_code: "invalid_time" };
    preferredTime = rawTime;
  }

  return { ok: true, preferredDate, preferredTime };
}
