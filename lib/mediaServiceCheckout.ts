import Stripe from "stripe";
import { getSiteUrl } from "@/lib/siteUrl";
import {
  MEDIA_SERVICE_PACKAGES,
  type MediaServicePackageId,
} from "@/lib/media-packages";

export type MediaServiceCheckoutResult =
  | { enabled: false; reason: "flag_off" | "custom_package" | "missing_stripe" }
  | { enabled: true; url: string; sessionId: string };

/**
 * Public + server flag. Default OFF.
 * Spec: NEXT_PUBLIC_MEDIA_CHECKOUT_ENABLED=false — lead capture only.
 */
export function isMediaServiceCheckoutEnabled(): boolean {
  const raw = (
    process.env.NEXT_PUBLIC_MEDIA_CHECKOUT_ENABLED ??
    process.env.MEDIA_CHECKOUT_ENABLED ??
    ""
  )
    .trim()
    .toLowerCase();
  return raw === "1" || raw === "true" || raw === "yes" || raw === "on";
}

/**
 * Prepared Stripe hook for Servicii Media (QuickExit, LLC).
 * Does nothing while the feature flag is off. No live keys in code.
 */
export async function createMediaCheckout(
  mediaPackage: MediaServicePackageId,
  options?: { requestId?: string; locale?: "ro" | "en" },
): Promise<MediaServiceCheckoutResult> {
  if (!isMediaServiceCheckoutEnabled()) {
    return { enabled: false, reason: "flag_off" };
  }

  const selected = MEDIA_SERVICE_PACKAGES[mediaPackage];
  if (!selected || selected.priceRon === null) {
    return { enabled: false, reason: "custom_package" };
  }

  const stripeApiKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!stripeApiKey) {
    return { enabled: false, reason: "missing_stripe" };
  }

  const locale = options?.locale === "en" ? "en" : "ro";
  const siteUrl = getSiteUrl();
  const stripe = new Stripe(stripeApiKey);
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    success_url: `${siteUrl}/${locale}/servicii-media?checkout=success`,
    cancel_url: `${siteUrl}/${locale}/servicii-media?checkout=cancel`,
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "ron",
          unit_amount: Math.round(selected.priceRon * 100),
          product_data: {
            name: `QuickExit Servicii Media — ${selected.name}`,
          },
        },
      },
    ],
    metadata: {
      type: "media_service",
      checkout_type: "media_service",
      media_service_package: mediaPackage,
      media_service_request_id: options?.requestId ?? "",
    },
  });

  if (!session.url) {
    return { enabled: false, reason: "missing_stripe" };
  }

  return { enabled: true, url: session.url, sessionId: session.id };
}
