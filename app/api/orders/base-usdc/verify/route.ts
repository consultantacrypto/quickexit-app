import { NextResponse } from "next/server";
import {
  authenticateCheckoutUser,
  extractBearerToken,
  verifyBaseUsdcOrder,
} from "@/lib/baseUsdcOrders";
import { isBaseUsdcCheckoutEnabled } from "@/lib/baseUsdcPublic";
import { captureException, ensureCorrelationId, logError } from "@/lib/observability";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const correlationId = ensureCorrelationId(req.headers);
  try {
    if (!isBaseUsdcCheckoutEnabled()) {
      return NextResponse.json(
        { error: "Plata USDC pe Base nu este configurată.", code: "base_usdc_disabled" },
        { status: 503 },
      );
    }

    const bearer = extractBearerToken(req);
    if (!bearer) {
      return NextResponse.json(
        { error: "Autentificare necesară pentru checkout." },
        { status: 401 },
      );
    }

    const auth = await authenticateCheckoutUser(bearer);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    const orderId = String(body?.orderId ?? body?.order_id ?? "").trim();
    const txHash = String(body?.txHash ?? body?.tx_hash ?? "").trim();

    const verified = await verifyBaseUsdcOrder({
      userId: auth.userId,
      orderId,
      txHash,
    });

    if (!verified.ok) {
      return NextResponse.json(
        { error: verified.error, code: verified.code },
        { status: verified.status },
      );
    }

    return NextResponse.json(verified.payload, { status: verified.status });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Eroare internă la verificarea USDC.";
    logError({
      component: "base_usdc_checkout",
      operation: "verify_unhandled",
      result: "error",
      error_code: "verify_unhandled",
      correlation_id: correlationId,
      message: message.slice(0, 200),
    });
    captureException(error, {
      component: "base_usdc_checkout",
      operation: "verify_unhandled",
      correlation_id: correlationId,
      error_code: "verify_unhandled",
      level: "error",
    });
    return NextResponse.json({ error: "Nu am putut verifica plata USDC." }, { status: 500 });
  }
}
