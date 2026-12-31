const SCHEMA_AVAILABILITY_RE = /^https:\/\/schema\.org\/[A-Za-z]+$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function verifiedSchemaAvailability(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!SCHEMA_AVAILABILITY_RE.test(trimmed)) return null;
  return trimmed;
}

export function verifiedAvailabilityDate(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!DATE_RE.test(trimmed)) return null;
  return trimmed;
}

export function withVerifiedAvailability<T extends Record<string, unknown>>(
  offer: T,
  value: unknown,
): T {
  const availability = verifiedSchemaAvailability(value);
  if (!availability) return offer;
  return { ...offer, availability };
}
