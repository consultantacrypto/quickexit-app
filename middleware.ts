import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { canonicalRedirectUrl, requestUrlForRedirect, rewriteXDefaultLinkHeader } from "./lib/seoRedirects";
import { routing } from "./src/i18n/routing";
import { refreshSupabaseSession } from "./lib/supabase/middleware";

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

export async function middleware(request: NextRequest) {
  const target = canonicalRedirectUrl(currentUrl(request));
  if (target) {
    // 308, not next-intl's default 307. One hop, including apex → www + /ro.
    return refreshSupabaseSession(request, NextResponse.redirect(target, 308));
  }

  const { pathname } = request.nextUrl;
  // /bmk and /dealeri are public unprefixed URLs (rewritten to /ro/...).
  // next-intl must not redirect them to /ro/bmk or /ro/dealeri.
  if (
    pathname === "/bmk" ||
    pathname === "/bmk/" ||
    pathname === "/dealeri" ||
    pathname === "/dealeri/" ||
    pathname.startsWith("/media/listings/")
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
  // Unchanged: API routes intentionally excluded (Bearer auth semantics preserved).
  matcher: ["/((?!api|trpc|_next|_vercel|.*\\..*).*)"],
};
