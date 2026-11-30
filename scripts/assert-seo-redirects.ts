import { readFileSync } from "node:fs";
import {
  APEX_HOST,
  APEX_HOST_PATTERN,
  CANONICAL_HOST,
  CANONICAL_ORIGIN,
  apexAssetRedirects,
  canonicalRedirectUrl,
  requestUrlForRedirect,
  rewriteXDefaultLinkHeader,
} from "../lib/seoRedirects";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    console.error(`FAIL ${message}`);
    process.exit(1);
  }
}

function target(input: string): URL | null {
  return canonicalRedirectUrl(new URL(input));
}

function href(input: string): string | null {
  return target(input)?.href ?? null;
}

assert(href("https://www.quickexit.ro/tarife") === "https://www.quickexit.ro/ro/tarife", "www /tarife → /ro/tarife");
assert(href("https://www.quickexit.ro/tarife/") === "https://www.quickexit.ro/ro/tarife", "trailing slash collapses in the same hop");
assert(
  href("https://www.quickexit.ro/anunt/ce6abdb4-49d4-4a9c-9a81-0590549fc500") ===
    "https://www.quickexit.ro/ro/anunt/ce6abdb4-49d4-4a9c-9a81-0590549fc500",
  "listing alias keeps the id under /ro",
);
assert(href("https://www.quickexit.ro/pune-anunt") === "https://www.quickexit.ro/ro/pune-anunt", "publish alias");
assert(href("https://www.quickexit.ro/") === "https://www.quickexit.ro/ro", "home alias");
assert(href("https://www.quickexit.ro") === "https://www.quickexit.ro/ro", "home without slash");

const withQuery = href("https://www.quickexit.ro/tarife?utm_source=test&utm_medium=cpc&foo=1");
assert(
  withQuery === "https://www.quickexit.ro/ro/tarife?utm_source=test&utm_medium=cpc&foo=1",
  "query string is copied unchanged",
);

assert(href("https://www.quickexit.ro/ro") === null, "prefixed /ro is already canonical");
assert(href("https://www.quickexit.ro/ro/tarife") === null, "prefixed page is not redirected");
assert(href("https://www.quickexit.ro/en") === null, "English home is not folded into /ro");
assert(href("https://www.quickexit.ro/en/tarife?x=1") === null, "English page stays");
assert(href("https://www.quickexit.ro/bmk") === null, "/bmk stays unprefixed on www");
assert(href("https://www.quickexit.ro/bmk/") === null, "/bmk/ stays unprefixed on www");
assert(href("https://www.quickexit.ro/dealeri") === null, "/dealeri stays unprefixed on www");

assert(
  href("https://quickexit.ro/tarife?foo=1") === "https://www.quickexit.ro/ro/tarife?foo=1",
  "apex page is one hop to www + /ro",
);
assert(
  href("https://quickexit.ro/anunt/ce6abdb4-49d4-4a9c-9a81-0590549fc500") ===
    "https://www.quickexit.ro/ro/anunt/ce6abdb4-49d4-4a9c-9a81-0590549fc500",
  "apex listing is one hop",
);
assert(href("https://quickexit.ro/") === "https://www.quickexit.ro/ro", "apex home is one hop");
assert(href("https://quickexit.ro/ro/tarife") === "https://www.quickexit.ro/ro/tarife", "apex prefixed page only changes host");
assert(href("https://quickexit.ro/en/tarife") === "https://www.quickexit.ro/en/tarife", "apex English page only changes host");
assert(href("https://quickexit.ro/bmk") === "https://www.quickexit.ro/bmk", "apex /bmk does not gain /ro");
assert(href("https://quickexit.ro/dealeri/") === "https://www.quickexit.ro/dealeri", "apex /dealeri/ drops the slash and stays unprefixed");
assert(href("http://quickexit.ro/tarife") === "https://www.quickexit.ro/ro/tarife", "apex http becomes https www");

assert(href("https://quickexit.ro/robots.txt") === "https://www.quickexit.ro/robots.txt", "apex robots.txt has no locale");
assert(href("https://quickexit.ro/api/stripe/webhook") === "https://www.quickexit.ro/api/stripe/webhook", "apex API has no locale");
assert(href("https://www.quickexit.ro/robots.txt") === null, "www robots.txt is not redirected");
assert(href("https://www.quickexit.ro/api/stripe/webhook") === null, "www API is not redirected");
assert(href("https://www.quickexit.ro/bmk/bmk-logo-512.png") === null, "www static file is not redirected");
assert(
  href("https://quickexit.ro/bmk/bmk-logo-512.png") === "https://www.quickexit.ro/bmk/bmk-logo-512.png",
  "apex static file keeps its path",
);

assert(href("http://localhost:3000/tarife?a=1") === "http://localhost:3000/ro/tarife?a=1", "local alias stays on localhost");
assert(href("http://127.0.0.1:3010/pune-anunt") === "http://127.0.0.1:3010/ro/pune-anunt", "loopback alias");
assert(href("https://quickexit-app-git-preview.vercel.app/tarife") === "https://quickexit-app-git-preview.vercel.app/ro/tarife", "preview host is not sent to production");

const fromForwarded = requestUrlForRedirect({
  protocol: "http:",
  host: "127.0.0.1:3019",
  pathname: "/tarife",
  search: "?foo=1",
  headerHost: "127.0.0.1:3019",
  forwardedHost: "quickexit.ro",
});
assert(fromForwarded.href === "https://quickexit.ro/tarife?foo=1", "forwarded apex host replaces the internal host");
assert(
  canonicalRedirectUrl(fromForwarded)?.href === "https://www.quickexit.ro/ro/tarife?foo=1",
  "forwarded apex host redirects in one hop",
);
const ignoredHost = requestUrlForRedirect({
  protocol: "http:",
  host: "127.0.0.1:3019",
  pathname: "/tarife",
  search: "",
  headerHost: "evil.example",
  forwardedHost: null,
});
assert(ignoredHost.hostname === "127.0.0.1", "unrelated host headers are not copied into the URL");

const hostPattern = new RegExp(`^${APEX_HOST_PATTERN}$`);
assert(hostPattern.test(APEX_HOST), "apex host pattern matches the apex");
assert(!hostPattern.test(CANONICAL_HOST), "apex host pattern does not match www");
assert(!hostPattern.test("notquickexit.ro"), "apex host pattern is anchored");

const rules = apexAssetRedirects();
assert(rules.length === 6, "six apex asset redirects");
assert(rules.every((rule) => rule.permanent === true), "asset redirects are permanent");
assert(rules.every((rule) => rule.has[0]?.value === APEX_HOST_PATTERN), "asset redirects match only the apex host");
assert(rules.every((rule) => rule.destination.startsWith(`${CANONICAL_ORIGIN}/`)), "asset redirects land on www");
assert(rules.some((rule) => rule.source === "/api/:path*"), "API is covered outside middleware");
assert(rules.some((rule) => rule.source === "/:file.:ext"), "top-level files are covered");
assert(!rules.some((rule) => rule.destination.includes("/ro/")), "asset redirects do not add a locale");

const header = rewriteXDefaultLinkHeader(
  `<https://www.quickexit.ro/ro>; rel="alternate"; hreflang="ro", <https://www.quickexit.ro/en>; rel="alternate"; hreflang="en", <https://www.quickexit.ro/>; rel="alternate"; hreflang="x-default"`,
);
assert(header.includes('hreflang="ro"'), "ro alternate stays");
assert(header.includes('hreflang="en"'), "en alternate stays");
assert(
  header.includes('<https://www.quickexit.ro/ro>; rel="alternate"; hreflang="x-default"'),
  "home x-default is the 200 /ro URL",
);
assert(!header.includes("hreflang=\"x-default\"" ) || header.includes("https://www.quickexit.ro/ro>; rel=\"alternate\"; hreflang=\"x-default\""), "x-default was rewritten");

const tarifeHeader = rewriteXDefaultLinkHeader(
  `<https://www.quickexit.ro/ro/tarife>; rel="alternate"; hreflang="ro", <https://www.quickexit.ro/en/tarife>; rel="alternate"; hreflang="en", <https://www.quickexit.ro/tarife>; rel="alternate"; hreflang="x-default"`,
);
assert(
  tarifeHeader.includes('<https://www.quickexit.ro/ro/tarife>; rel="alternate"; hreflang="x-default"'),
  "tarife x-default is /ro/tarife",
);

const bmkHeader = rewriteXDefaultLinkHeader(
  `<https://www.quickexit.ro/bmk>; rel="alternate"; hreflang="x-default"`,
);
assert(bmkHeader.includes("https://www.quickexit.ro/bmk>; rel=\"alternate\"; hreflang=\"x-default\""), "/bmk x-default stays");

const already = `<https://www.quickexit.ro/ro/tarife>; rel="alternate"; hreflang="x-default"`;
assert(rewriteXDefaultLinkHeader(already) === already, "locale x-default is left as-is");

const middleware = readFileSync("middleware.ts", "utf8");
const nextConfig = readFileSync("next.config.ts", "utf8");
assert(middleware.includes("canonicalRedirectUrl"), "middleware uses the canonical redirect");
assert(middleware.includes("308"), "middleware redirect status is 308");
assert(middleware.includes("rewriteXDefaultLinkHeader"), "middleware rewrites x-default");
assert(middleware.includes('pathname === "/bmk"'), "/bmk still skips locale prefixing");
assert(middleware.includes('pathname === "/dealeri"'), "/dealeri still skips locale prefixing");
assert(!middleware.includes("searchParams.delete"), "middleware does not strip query keys");
assert(!middleware.includes("utm_source"), "middleware does not special-case UTM deletion");
assert(nextConfig.includes("apexAssetRedirects"), "next.config owns apex asset redirects");

console.log("PASS assert-seo-redirects");
