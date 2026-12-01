import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { isPubliclyAvailableStatus, PUBLIC_AVAILABILITY_OR } from "@/lib/listingInventory";
import {
  isAllowedPublicListingImageSource,
  isPublicListingId,
  parsePublicListingMediaIndex,
} from "@/lib/publicListingPayload";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_IMAGE_BYTES = 12 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 12_000;
const R2_HOST = "pub-a59ba04ade6e43e4a85828560315c867.r2.dev";

function env(name: string): string | null {
  const value = process.env[name];
  if (!value || !value.trim()) return null;
  return value.trim();
}

function createServerSupabase() {
  const supabaseUrl = env("NEXT_PUBLIC_SUPABASE_URL");
  const supabaseAnonKey = env("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  if (!supabaseUrl || !supabaseAnonKey) return null;
  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

function notFound() {
  return new NextResponse(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ listingId: string; index: string }> },
) {
  const { listingId: rawId, index: rawIndex } = await context.params;
  const listingId = typeof rawId === "string" ? rawId.trim() : "";
  const index = parsePublicListingMediaIndex(rawIndex);
  if (!isPublicListingId(listingId) || index == null) return notFound();

  const supabase = createServerSupabase();
  if (!supabase) return notFound();

  const { data, error } = await supabase
    .from("listings")
    .select("id,images,status,is_seed,availability_status")
    .eq("id", listingId)
    .eq("status", "active")
    .eq("is_seed", false)
    .or(PUBLIC_AVAILABILITY_OR)
    .maybeSingle();

  if (error || !data) return notFound();
  if (!isPubliclyAvailableStatus((data as { availability_status?: unknown }).availability_status)) {
    return notFound();
  }

  const images = Array.isArray((data as { images?: unknown }).images)
    ? ((data as { images: unknown[] }).images)
    : [];
  const source = images[index];
  if (typeof source !== "string" || !source.trim()) return notFound();

  const supabaseOrigin = env("NEXT_PUBLIC_SUPABASE_URL");
  if (
    !isAllowedPublicListingImageSource(source.trim(), {
      supabaseOrigin,
      r2Host: R2_HOST,
    })
  ) {
    return notFound();
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const upstream = await fetch(source.trim(), {
      method: "GET",
      redirect: "manual",
      signal: controller.signal,
      headers: { Accept: "image/*,application/octet-stream;q=0.8" },
    });
    if (!upstream.ok || !upstream.body) return notFound();
    const contentType = (upstream.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (contentType && !contentType.startsWith("image/")) return notFound();
    const lengthHeader = upstream.headers.get("content-length");
    if (lengthHeader) {
      const length = Number.parseInt(lengthHeader, 10);
      if (Number.isFinite(length) && length > MAX_IMAGE_BYTES) return notFound();
    }
    const buffer = Buffer.from(await upstream.arrayBuffer());
    if (buffer.byteLength > MAX_IMAGE_BYTES) return notFound();
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": contentType || "application/octet-stream",
        "Cache-Control": "public, max-age=3600, s-maxage=86400",
        "Content-Disposition": "inline",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return notFound();
  } finally {
    clearTimeout(timer);
  }
}
