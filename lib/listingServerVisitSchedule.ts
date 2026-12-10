import { createClient } from "@supabase/supabase-js";
import type { NextFetchEvent, NextRequest, NextResponse } from "next/server";
import { getClientIp } from "@/lib/evaluateSafety";
import { listingTrafficWriteAllowed } from "@/lib/listingTraffic";
import {
  LISTING_SERVER_VISITS_FLAG,
  LISTING_SERVER_VISITS_HASH_SALT,
  LISTING_SERVER_VISITS_TABLE,
  LISTING_SERVER_VISITS_TIMEOUT_MS,
  buildListingServerVisitRow,
  insertListingServerVisit,
  listingServerVisitsEnabled,
  shouldRecordListingServerVisit,
  type ListingServerVisitRow,
} from "@/lib/listingServerVisit";

function headerValue(request: NextRequest, name: string, max = 300): string | null {
  const value = request.headers.get(name);
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, max);
}

/**
 * Schedules one anonymous visit write after the response is sent.
 * The flag defaults off. A missing table, a short timeout, or a refused
 * production write never changes the response and never blocks it.
 * Video publish time is not on the request, so publishedAt stays null here.
 * The minute rule still runs when a caller passes a timestamp into the pure helper.
 */
export function scheduleListingServerVisit(
  request: NextRequest,
  response: NextResponse,
  event: NextFetchEvent,
): NextResponse {
  try {
    const enabled = listingServerVisitsEnabled(process.env[LISTING_SERVER_VISITS_FLAG]);
    if (
      !shouldRecordListingServerVisit({
        enabled,
        method: request.method,
        pathname: request.nextUrl.pathname,
        status: response.status,
      })
    ) {
      return response;
    }
    if (
      !listingTrafficWriteAllowed({
        vercelEnv: process.env.VERCEL_ENV,
        supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
      })
    ) {
      return response;
    }
    const visitedAt = new Date();
    const snapshot = {
      method: request.method,
      pathname: request.nextUrl.pathname,
      search: request.nextUrl.search,
      referrer: headerValue(request, "referer", 1_000),
      userAgent: headerValue(request, "user-agent", 400),
      purpose: headerValue(request, "purpose"),
      xPurpose: headerValue(request, "x-purpose"),
      secPurpose: headerValue(request, "sec-purpose"),
      secFetchMode: headerValue(request, "sec-fetch-mode", 40),
      secFetchDest: headerValue(request, "sec-fetch-dest", 40),
      secFetchUser: headerValue(request, "sec-fetch-user", 20),
      nextRouterPrefetch: headerValue(request, "next-router-prefetch", 8),
      rsc: headerValue(request, "rsc", 8),
      visitedAt,
      publishedAt: null,
      ipForHash: getClientIp(request.headers),
      hashSalt: process.env[LISTING_SERVER_VISITS_HASH_SALT] ?? null,
    };
    const work = recordListingServerVisit(snapshot).catch(() => undefined);
    event.waitUntil(work);
  } catch {
    // measurement must not change the page
  }
  return response;
}

async function recordListingServerVisit(snapshot: {
  method: string;
  pathname: string;
  search: string;
  referrer: string | null;
  userAgent: string | null;
  purpose: string | null;
  xPurpose: string | null;
  secPurpose: string | null;
  secFetchMode: string | null;
  secFetchDest: string | null;
  secFetchUser: string | null;
  nextRouterPrefetch: string | null;
  rsc: string | null;
  visitedAt: Date;
  publishedAt: null;
  ipForHash: string | null;
  hashSalt: string | null;
}): Promise<void> {
  const row = await buildListingServerVisitRow(snapshot);
  if (!row) return;
  const outcome = await insertListingServerVisit({
    row,
    timeoutMs: LISTING_SERVER_VISITS_TIMEOUT_MS,
    insert: insertListingServerVisitRow,
  });
  if (outcome === "failed") {
    console.error("[listing-server-visit] insert failed");
  }
}

async function insertListingServerVisitRow(
  row: ListingServerVisitRow,
): Promise<{ errorCode: string | null; message: string | null }> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!supabaseUrl || !serviceRoleKey) {
    return { errorCode: "missing_env", message: null };
  }
  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await supabase.from(LISTING_SERVER_VISITS_TABLE).insert(row);
  if (!error) return { errorCode: null, message: null };
  return { errorCode: error.code ?? "error", message: error.message ?? null };
}
