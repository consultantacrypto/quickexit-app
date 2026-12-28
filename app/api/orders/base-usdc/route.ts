import { NextResponse } from "next/server";
import {
  authenticateCheckoutUser,
  createBaseUsdcOrder,
  extractBearerToken,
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
    const created = await createBaseUsdcOrder({
      userId: auth.userId,
      sessionEmail: auth.email,
      body: {
        type: body?.type === "demand" ? "demand" : "listing",
        listingId: typeof body?.listingId === "string" ? body.listingId : undefined,
        demandId: typeof body?.demandId === "string" ? body.demandId : undefined,
        email: typeof body?.email === "string" ? body.email : undefined,
        mediaPackage: body?.mediaPackage,
        locale: body?.locale === "en" ? "en" : "ro",
      },
    });

    if (!created.ok) {
      return NextResponse.json(
        { error: created.error, code: created.code },
        { status: created.status },
      );
    }

    return NextResponse.json(created.payload, { status: created.status });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Eroare internă la comanda USDC.";
    logError({
      component: "base_usdc_checkout",
      operation: "create_unhandled",
      result: "error",
      error_code: "create_unhandled",
      correlation_id: correlationId,
      message: message.slice(0, 200),
    });
    captureException(error, {
      component: "base_usdc_checkout",
      operation: "create_unhandled",
      correlation_id: correlationId,
      error_code: "create_unhandled",
      level: "error",
    });
    return NextResponse.json({ error: "Nu am putut inițializa plata USDC." }, { status: 500 });
  }
}
