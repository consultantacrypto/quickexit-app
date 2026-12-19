const CLARITY_ID_RE = /^[A-Za-z0-9]+$/;

/**
 * Public Microsoft Clarity project id from NEXT_PUBLIC_MICROSOFT_CLARITY_ID.
 * Empty, missing, or non-alphanumeric values disable the tag.
 */
export function readMicrosoftClarityId(
  raw: string | undefined = process.env.NEXT_PUBLIC_MICROSOFT_CLARITY_ID,
): string | null {
  if (typeof raw !== "string") return null;
  const id = raw.trim();
  if (!id) return null;
  if (!CLARITY_ID_RE.test(id)) return null;
  return id;
}
