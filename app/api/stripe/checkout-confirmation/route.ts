import { NextResponse } from "next/server";
import Stripe from "stripe";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseAnonKey, getSupabaseProjectUrl } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

/**
 * Read-only payment confirmation for GA4 purchase.
 * Returns { paid, transaction_id, value, currency, checkout_type } only when:
 * - the caller is signed in,
 * - the Checkout Session belongs to that user (metadata.userId),
 * - Stripe reports payment_status "paid".
 * No writes to Stripe or Supabase. No email or personal data in the response.
 */

const SESSION_ID_RE = /^cs_(live|test)_[A-Za-z0-9]{8,200}$/;

function extractBearerToken(req: Request): string | null {
  const header = req.headers.get("authorization") || req.headers.get("Authorization");
  if (!header?.startsWith("Bearer ")) return null;
  const token = header.slice(7).trim();
  return token || null;
}

export type CheckoutConfirmation = {
  paid: boolean;
  transaction_id: string;
  value: number;
  currency: string;
  checkout_type: "listing" | "demand";
};

export function confirmationFromSession(
  session: Pick<Stripe.Checkout.Session, "id" | "payment_status" | "amount_total" | "currency" | "metadata">,
  userId: string,
): { status: 200; body: CheckoutConfirmation } | { status: 404 | 409 } {
  const metadata = (session.metadata ?? {}) as Record<string, string>;
  const owner = String(metadata.userId ?? metadata.user_id ?? "").trim();
  if (!owner || owner !== userId) return { status: 404 };
  const type = metadata.type === "demand" ? "demand" : metadata.type === "listing" ? "listing" : null;
  if (!type) return { status: 404 };
  if (session.payment_status !== "paid") return { status: 409 };
  const amountMinor = Number(session.amount_total ?? NaN);
  const currency = String(session.currency ?? "").trim().toUpperCase();
  if (!Number.isInteger(amountMinor) || amountMinor < 0 || !/^[A-Z]{3}$/.test(currency)) {
    return { status: 409 };
  }
  return {
    status: 200,
    body: {
      paid: true,
      transaction_id: session.id,
      value: amountMinor / 100,
      currency,
      checkout_type: type,
    },
  };
}

export async function POST(req: Request) {
  const noStore = { headers: { "Cache-Control": "no-store" } };
  try {
    const bearer = extractBearerToken(req);
    if (!bearer) return NextResponse.json({ error: "unauthorized" }, { status: 401, ...noStore });

    const body = (await req.json().catch(() => null)) as { session_id?: unknown } | null;
    const sessionId = typeof body?.session_id === "string" ? body.session_id.trim() : "";
    if (!SESSION_ID_RE.test(sessionId)) {
      return NextResponse.json({ error: "invalid_session" }, { status: 400, ...noStore });
    }

    const stripeApiKey = process.env.STRIPE_SECRET_KEY;
    if (!stripeApiKey) return NextResponse.json({ error: "unavailable" }, { status: 503, ...noStore });

    const authSupabase = createClient(getSupabaseProjectUrl(), getSupabaseAnonKey(), {
      global: { headers: { Authorization: `Bearer ${bearer}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const {
      data: { user },
      error: authError,
    } = await authSupabase.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: "unauthorized" }, { status: 401, ...noStore });

    const stripe = new Stripe(stripeApiKey, {
      // Same pinned API version as /api/stripe/checkout.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- pinned legacy Stripe API version
      apiVersion: "2023-10-16" as any,
    });
    let session: Stripe.Checkout.Session;
    try {
      session = await stripe.checkout.sessions.retrieve(sessionId);
    } catch {
      return NextResponse.json({ error: "not_found" }, { status: 404, ...noStore });
    }
    const result = confirmationFromSession(session, user.id);
    if (result.status !== 200) {
      return NextResponse.json(
        { paid: false, error: result.status === 409 ? "not_paid" : "not_found" },
        { status: result.status, ...noStore },
      );
    }
    return NextResponse.json(result.body, { status: 200, ...noStore });
  } catch {
    return NextResponse.json({ error: "unavailable" }, { status: 503, ...noStore });
  }
}
