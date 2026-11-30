/**
 * /media/listings must not be locale-prefixed.
 * CI-safe: no network, no database.
 */
import { readFileSync } from "node:fs";
import { NextRequest } from "next/server";
import { middleware } from "../middleware";
import { canonicalRedirectUrl, isPublicListingMediaPath } from "../lib/seoRedirects";

function fail(message: string): never {
  console.error(`FAIL ${message}`);
  process.exit(1);
}

function assert(condition: unknown, message: string) {
  if (!condition) fail(message);
}

function redirectHref(input: string): string | null {
  return canonicalRedirectUrl(new URL(input))?.href ?? null;
}

const mediaPath = "/media/listings/x/0";
assert(isPublicListingMediaPath(mediaPath), "listing image path is recognized");
assert(isPublicListingMediaPath("/media/listings/x/0/"), "trailing slash still counts as the image route");
assert(!isPublicListingMediaPath("/media"), "marketing /media is not the image route");
assert(!isPublicListingMediaPath("/media/"), "marketing /media/ is not the image route");
assert(!isPublicListingMediaPath("/ro/media"), "locale marketing page is not the image route");

assert(redirectHref(`https://www.quickexit.ro${mediaPath}`) === null, "www listing image is not redirected");
assert(
  redirectHref(`https://www.quickexit.ro${mediaPath}?utm_source=share&utm_medium=social`) === null,
  "share query on a listing image is not redirected",
);
assert(
  redirectHref("https://quickexit-app-git-preview.vercel.app/media/listings/x/0") === null,
  "preview host does not prefix the image path",
);
assert(redirectHref("http://localhost:3000/media/listings/x/0") === null, "localhost image path is not redirected");
assert(
  redirectHref("https://quickexit.ro/media/listings/x/0") === null,
  "apex listing image is not canonical-redirected",
);
assert(
  redirectHref("https://www.quickexit.ro/ro/media/listings/x/0") === null,
  "already-prefixed image path is not redirected again",
);

assert(
  redirectHref("https://www.quickexit.ro/tarife") === "https://www.quickexit.ro/ro/tarife",
  "/tarife still redirects to /ro/tarife",
);
assert(redirectHref("https://www.quickexit.ro/bmk") === null, "/bmk stays unprefixed on www");
assert(redirectHref("https://www.quickexit.ro/dealeri") === null, "/dealeri stays unprefixed on www");
assert(redirectHref("https://quickexit.ro/bmk") === "https://www.quickexit.ro/bmk", "apex /bmk does not gain /ro");
assert(
  redirectHref("https://quickexit.ro/dealeri/") === "https://www.quickexit.ro/dealeri",
  "apex /dealeri/ drops the slash and stays unprefixed",
);
assert(
  redirectHref("https://www.quickexit.ro/media") === "https://www.quickexit.ro/ro/media",
  "marketing /media still gains /ro",
);

const middlewareSource = readFileSync("middleware.ts", "utf8");
const bypassAt = middlewareSource.indexOf("isPublicListingMediaPath(pathname)");
const canonicalAt = middlewareSource.indexOf("canonicalRedirectUrl(");
const i18nAt = middlewareSource.indexOf("handleI18nRouting(request)");
assert(bypassAt >= 0 && canonicalAt > bypassAt, "image bypass returns before the canonical redirect");
assert(i18nAt > bypassAt, "image bypass returns before next-intl");
assert(middlewareSource.includes("NextResponse.redirect(target, 308)"), "/tarife path still uses 308");
assert(
  middlewareSource.includes("media/listings"),
  "matcher excludes /media/listings",
);

const matcher = middlewareSource.match(/matcher:\s*\["([^"]+)"\]/)?.[1];
assert(matcher, "middleware exports a matcher");
const matcherRe = new RegExp(`^${matcher}$`);
assert(!matcherRe.test("/media/listings/x/0"), "matcher does not run middleware for listing images");
assert(!matcherRe.test("/media/listings/x/0/"), "matcher skips the trailing-slash image path");
assert(matcherRe.test("/tarife"), "matcher still includes /tarife");
assert(matcherRe.test("/media"), "matcher still includes marketing /media");
assert(matcherRe.test("/bmk"), "matcher still includes /bmk");
assert(matcherRe.test("/dealeri"), "matcher still includes /dealeri");
assert(!matcherRe.test("/api/health"), "matcher still skips API routes");

async function responseOf(input: string) {
  return middleware(new NextRequest(input));
}

async function main() {
  const imageResponse = await responseOf("https://www.quickexit.ro/media/listings/x/0");
  assert(imageResponse.status !== 307 && imageResponse.status !== 308, "middleware does not redirect listing images");
  assert(imageResponse.headers.get("location") == null, "middleware sets no Location on listing images");
  assert(imageResponse.headers.get("x-middleware-next") === "1", "listing images continue to the route");

  const shareResponse = await responseOf(
    "https://www.quickexit.ro/media/listings/x/0?utm_source=share&utm_medium=social",
  );
  assert(shareResponse.status !== 307 && shareResponse.status !== 308, "share query does not 307 the image route");
  assert(shareResponse.headers.get("location") == null, "share query is not cleaned up with a redirect");

  const bmkResponse = await responseOf("https://www.quickexit.ro/bmk");
  assert(bmkResponse.status !== 307 && bmkResponse.status !== 308, "/bmk is not redirected on www");
  assert(bmkResponse.headers.get("location") == null, "/bmk has no Location on www");

  const dealeriResponse = await responseOf("https://www.quickexit.ro/dealeri");
  assert(dealeriResponse.status !== 307 && dealeriResponse.status !== 308, "/dealeri is not redirected on www");
  assert(dealeriResponse.headers.get("location") == null, "/dealeri has no Location on www");

  // /tarife still attaches a session refresh. Stub the auth call so CI stays offline.
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "ci_stub_anon_key";
  const previousFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ message: "stub" }), {
      status: 401,
      headers: { "content-type": "application/json" },
    })) as typeof fetch;
  try {
    const tarifeResponse = await responseOf("https://www.quickexit.ro/tarife");
    assert(tarifeResponse.status === 308, "middleware still 308s /tarife");
    assert(
      tarifeResponse.headers.get("location") === "https://www.quickexit.ro/ro/tarife",
      "middleware Location for /tarife is /ro/tarife",
    );
  } finally {
    globalThis.fetch = previousFetch;
  }

  console.log("assert-public-media-locale: PASS");
}

void main();
