import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import {
  canonicalRedirectUrl,
  isPublicListingMediaPath,
  requestUrlForRedirect,
  rewriteXDefaultLinkHeader,
} from "./lib/seoRedirects";
import { routing } from "./src/i18n/routing";
import { refreshSupabaseSession } from "./lib/supabase/middleware";
import { scheduleListingServerVisit } from "./lib/listingServerVisitSchedule";

const handleI18nRouting = createMiddleware(routing);

function currentUrl(request: NextRequest): URL {
  const { protocol, host, pathname, search } = request.nextUrl;
  return requestUrlForRedirect({
    protocol,
    host,
    pathname,
    search,
    headerHost: request.headers.get("host"),
    forwardedHost: request.headers.get("x-forwarded-host"),
  });
}

export async function middleware(request: NextRequest, event: NextFetchEvent) {
  const response = await routeRequest(request);
  return scheduleListingServerVisit(request, response, event);
}

async function routeRequest(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl;
  // Before the canonical 308 and next-intl's default 307. Listing images have
  // no locale page; either redirect would send /media/listings/... to
  // /ro/media/listings/... and the route would never run. Query strings
  // (including share UTMs) stay on this path — nothing strips them with a 307.
  if (isPublicListingMediaPath(pathname)) {
    return NextResponse.next();
  }

  const target = canonicalRedirectUrl(currentUrl(request));
  if (target) {
    // 308, not next-intl's default 307. One hop, including apex → www + /ro.
    return refreshSupabaseSession(request, NextResponse.redirect(target, 308));
  }

  // /bmk and /dealeri are public unprefixed URLs (rewritten to /ro/...).
  // next-intl must not redirect them to /ro/bmk or /ro/dealeri.
  if (
    pathname === "/bmk" ||
    pathname === "/bmk/" ||
    pathname === "/dealeri" ||
    pathname === "/dealeri/"
  ) {
    return NextResponse.next();
  }

  // Locale routing first (prefixed paths), then attach refreshed auth cookies.
  const response = handleI18nRouting(request);
  const link = response.headers.get("link");
  if (link) {
    const rewritten = rewriteXDefaultLinkHeader(link);
    if (rewritten !== link) response.headers.set("link", rewritten);
  }
  return refreshSupabaseSession(request, response);
}

export const config = {
  // API routes stay excluded (Bearer auth semantics preserved).
  // media/listings is excluded so the image route is not passed through
  // locale middleware even if the early return above is skipped.
  matcher: ["/((?!api|trpc|_next|_vercel|media/listings|.*\\..*).*)"],
};
