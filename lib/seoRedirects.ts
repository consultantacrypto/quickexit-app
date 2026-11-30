/**
 * Canonical host and locale aliases.
 *
 * Unprefixed pages (`/`, `/anunt/{id}`, `/tarife`, …) are aliases of the
 * Romanian URL. A permanent redirect has one target, so Accept-Language and
 * NEXT_LOCALE do not choose `/en` here. English stays on `/en/...`.
 * `/bmk` and `/dealeri` stay unprefixed: those paths are already canonical.
 * `/media/listings/...` is a first-party image route with no locale page.
 * It is not redirected at all: no `/ro` prefix and no host canonicalisation.
 *
 * The apex host only reaches this code after `quickexit.ro` is attached to
 * the deployment. Until then Vercel answers the apex with its own redirect.
 */

export const APEX_HOST = "quickexit.ro";
export const CANONICAL_HOST = "www.quickexit.ro";
export const CANONICAL_ORIGIN = `https://${CANONICAL_HOST}`;
export const DEFAULT_LOCALE = "ro";

/** Anchored by Next (`^value$`). The dot is escaped so it is not a wildcard. */
export const APEX_HOST_PATTERN = "quickexit\\.ro";

export type ApexAssetRedirect = {
  source: string;
  has: [{ type: "host"; value: string }];
  destination: string;
  permanent: true;
};

/**
 * Paths the middleware matcher skips (`api`, `trpc`, `_next`, `_vercel`, files
 * with a dot). Those still need apex → www, without a locale prefix.
 */
export function apexAssetRedirects(): ApexAssetRedirect[] {
  const has = [{ type: "host" as const, value: APEX_HOST_PATTERN }];
  const rule = (source: string, destination: string): ApexAssetRedirect => ({
    source,
    has: [{ ...has[0] }],
    destination,
    permanent: true,
  });
  return [
    rule("/api/:path*", `${CANONICAL_ORIGIN}/api/:path*`),
    rule("/trpc/:path*", `${CANONICAL_ORIGIN}/trpc/:path*`),
    rule("/_next/:path*", `${CANONICAL_ORIGIN}/_next/:path*`),
    rule("/_vercel/:path*", `${CANONICAL_ORIGIN}/_vercel/:path*`),
    rule("/:path*/:file.:ext", `${CANONICAL_ORIGIN}/:path*/:file.:ext`),
    rule("/:file.:ext", `${CANONICAL_ORIGIN}/:file.:ext`),
  ];
}

function stripTrailingSlash(pathname: string): string {
  if (pathname.length > 1 && pathname.endsWith("/")) return pathname.slice(0, -1);
  return pathname;
}

function hasLocalePrefix(pathname: string): boolean {
  return pathname === "/ro" || pathname.startsWith("/ro/") || pathname === "/en" || pathname.startsWith("/en/");
}

function isUnprefixedCanonical(pathname: string): boolean {
  return pathname === "/bmk" || pathname === "/dealeri";
}

/**
 * Public listing images (`/media/listings/{id}/{index}`) are served by a
 * route outside `[locale]`. Prefixing `/ro` makes og:image and JSON-LD 404.
 * The marketing page `/media` is not this path and still gains `/ro`.
 */
export function isPublicListingMediaPath(pathname: string): boolean {
  const bare = stripTrailingSlash(pathname);
  return bare === "/media/listings" || bare.startsWith("/media/listings/");
}

function isOutsideLocaleRouting(pathname: string): boolean {
  return (
    pathname === "/api" ||
    pathname.startsWith("/api/") ||
    pathname === "/trpc" ||
    pathname.startsWith("/trpc/") ||
    pathname.startsWith("/_next/") ||
    pathname.startsWith("/_vercel/") ||
    pathname.includes(".")
  );
}

function withDefaultLocale(pathname: string): string {
  if (pathname === "/") return `/${DEFAULT_LOCALE}`;
  return `/${DEFAULT_LOCALE}${pathname}`;
}

function productionHostname(value: string | null): string | null {
  const host = value?.split(",")[0]?.trim().split(":")[0]?.toLowerCase() ?? "";
  if (host === APEX_HOST || host === CANONICAL_HOST) return host;
  return null;
}

/**
 * URL the redirect decision should see. Preview and localhost keep the
 * connection host. The apex and www names are read from forwarded/host
 * headers so a request that reached the deployment on that name is
 * canonicalised even if the internal URL host differs. Other host header
 * values are ignored.
 */
export function requestUrlForRedirect(input: {
  protocol: string;
  host: string;
  pathname: string;
  search: string;
  headerHost: string | null;
  forwardedHost: string | null;
}): URL {
  const url = new URL(`${input.pathname}${input.search}`, `${input.protocol}//${input.host}`);
  const detected = productionHostname(input.forwardedHost) ?? productionHostname(input.headerHost);
  if (detected) {
    url.protocol = "https:";
    url.hostname = detected;
    url.port = "";
  }
  return url;
}

/**
 * One-hop permanent target, or null when the request is already canonical.
 * Query string is copied unchanged.
 */
export function canonicalRedirectUrl(current: URL): URL | null {
  if (isPublicListingMediaPath(current.pathname)) return null;

  const hostname = current.hostname.toLowerCase();
  const apex = hostname === APEX_HOST;

  if (isOutsideLocaleRouting(current.pathname)) {
    if (!apex) return null;
    const url = new URL(current.href);
    url.protocol = "https:";
    url.hostname = CANONICAL_HOST;
    url.port = "";
    return url;
  }

  const barePath = stripTrailingSlash(current.pathname);
  const localized = hasLocalePrefix(barePath);
  const exempt = isUnprefixedCanonical(barePath);
  if (!apex && (localized || exempt)) return null;

  const url = new URL(current.href);
  url.pathname = localized || exempt ? barePath : withDefaultLocale(barePath);
  if (apex) {
    url.protocol = "https:";
    url.hostname = CANONICAL_HOST;
    url.port = "";
  }
  return url;
}

const X_DEFAULT_ENTRY = /<([^>]+)>;\s*rel="alternate";\s*hreflang="x-default"/gi;

/**
 * next-intl points `x-default` at the unprefixed path, which redirects.
 * The default-locale URL is the 200 canonical (same choice as page metadata).
 */
export function rewriteXDefaultLinkHeader(link: string): string {
  return link.replace(X_DEFAULT_ENTRY, (full, raw: string) => {
    let url: URL;
    try {
      url = new URL(raw);
    } catch {
      return full;
    }
    const bare = stripTrailingSlash(url.pathname);
    if (
      isUnprefixedCanonical(bare) ||
      hasLocalePrefix(bare) ||
      isOutsideLocaleRouting(url.pathname) ||
      isPublicListingMediaPath(url.pathname)
    ) {
      return full;
    }
    url.pathname = withDefaultLocale(bare);
    return `<${url.toString()}>; rel="alternate"; hreflang="x-default"`;
  });
}
