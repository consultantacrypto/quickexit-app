/**
 * Optional alert for a new schedule-viewing lead.
 * Off unless QUICKEXIT_ENABLE_LEAD_ALERT=1.
 * The only recipient is QUICKEXIT_LEAD_ALERT_EMAIL, which must be the owner.
 * This module never accepts a seller, agency, or buyer address.
 * The message has no phone number and no buyer name.
 */

export type OwnerLeadAlertResult =
  | { ok: true; reason: "sent" }
  | { ok: false; reason: "disabled" | "missing_recipient" | "no_provider" | "send_failed" };

export type OwnerLeadAlertDeps = {
  fetchImpl?: typeof fetch;
  env?: Record<string, string | undefined>;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function readEnv(deps: OwnerLeadAlertDeps | undefined, key: string): string {
  const bag = deps?.env ?? process.env;
  return String(bag[key] ?? "").trim();
}

export function isOwnerLeadAlertEnabled(deps?: OwnerLeadAlertDeps): boolean {
  return readEnv(deps, "QUICKEXIT_ENABLE_LEAD_ALERT") === "1";
}

/** One owner address. Lists, spaces, and anything that is not a single email are refused. */
export function resolveOwnerLeadAlertRecipient(deps?: OwnerLeadAlertDeps): string | null {
  const raw = readEnv(deps, "QUICKEXIT_LEAD_ALERT_EMAIL").toLowerCase();
  if (!raw || raw.includes(",") || raw.includes(" ") || raw.includes(";")) return null;
  if (!EMAIL_RE.test(raw)) return null;
  return raw;
}

function sanitizeLine(value: string, max = 160): string {
  return value
    .replace(/[\r\n\u0000-\u001f\u007f]/g, " ")
    .replace(/[<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

export function buildOwnerLeadAlertPayload(input: {
  from: string;
  recipient: string;
  listingTitle: string;
  listingId: string;
  ref: string;
  locale?: "ro" | "en";
  preferredSlot?: string | null;
  preferredDate?: string | null;
  preferredTime?: string | null;
}): { from: string; to: string[]; subject: string; text: string } {
  const title = sanitizeLine(input.listingTitle) || "Anunț QuickExit";
  const ref = sanitizeLine(input.ref, 16);
  const when = [
    input.preferredDate ? sanitizeLine(input.preferredDate, 10) : null,
    input.preferredTime ? sanitizeLine(input.preferredTime, 5) : null,
    input.preferredSlot ? sanitizeLine(input.preferredSlot, 16) : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const locale = input.locale === "en" ? "en" : "ro";
  if (locale === "en") {
    return {
      from: input.from,
      to: [input.recipient],
      subject: `Viewing lead waiting for your approval: ${title}`,
      text: [
        "A schedule-viewing lead is waiting for your approval.",
        "Agents do not see it until you approve it.",
        `Listing: ${title}`,
        `Listing ID: ${sanitizeLine(input.listingId, 40)}`,
        `Ref: ${ref}`,
        ...(when ? [`When: ${when}`] : []),
        "Phone and name stay in listing_inquiries. This alert does not include them.",
      ].join("\n"),
    };
  }
  return {
    from: input.from,
    to: [input.recipient],
    subject: `Vizionare nouă, așteaptă aprobarea ta: ${title}`,
    text: [
      "O cerere de vizionare așteaptă aprobarea ta.",
      "Agenții nu o văd până nu o aprobi.",
      `Anunț: ${title}`,
      `ID anunț: ${sanitizeLine(input.listingId, 40)}`,
      `Ref: ${ref}`,
      ...(when ? [`Când: ${when}`] : []),
      "Telefonul și numele rămân în listing_inquiries. Această alertă nu le include.",
    ].join("\n"),
  };
}

export async function notifyOwnerOfViewingLead(
  input: {
    listingTitle: string;
    listingId: string;
    ref: string;
    locale?: "ro" | "en";
    preferredSlot?: string | null;
    preferredDate?: string | null;
    preferredTime?: string | null;
  },
  deps?: OwnerLeadAlertDeps,
): Promise<OwnerLeadAlertResult> {
  if (!isOwnerLeadAlertEnabled(deps)) return { ok: false, reason: "disabled" };

  const recipient = resolveOwnerLeadAlertRecipient(deps);
  if (!recipient) return { ok: false, reason: "missing_recipient" };

  const apiKey = readEnv(deps, "RESEND_API_KEY");
  const from = readEnv(deps, "RESEND_FROM");
  if (!apiKey || !from) return { ok: false, reason: "no_provider" };

  const fetchImpl = deps?.fetchImpl ?? fetch;
  const payload = buildOwnerLeadAlertPayload({
    from,
    recipient,
    listingTitle: input.listingTitle,
    listingId: input.listingId,
    ref: input.ref,
    locale: input.locale,
    preferredSlot: input.preferredSlot,
    preferredDate: input.preferredDate,
    preferredTime: input.preferredTime,
  });

  try {
    const response = await fetchImpl("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      console.warn("[notifyOwnerLead] provider rejected send", {
        listingId: input.listingId,
        status: response.status,
      });
      return { ok: false, reason: "send_failed" };
    }
    return { ok: true, reason: "sent" };
  } catch {
    console.warn("[notifyOwnerLead] send threw", { listingId: input.listingId });
    return { ok: false, reason: "send_failed" };
  }
}
