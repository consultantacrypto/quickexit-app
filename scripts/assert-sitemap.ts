import {
  CRYPTO_GUIDE_LAST_MODIFIED,
  STATIC_LAST_MODIFIED,
  buildListingSitemapEntries,
  buildStaticSitemapEntries,
  isActivePublicListingRow,
  isPublicListingSitemapId,
  mergeSitemapEntries,
  sitemapLastModified,
  staticAndCategorySitemapPaths,
} from "../lib/sitemapEntries";
import { CRYPTO_GUIDE_SLUGS } from "../lib/cryptoGuides";
import { PRODUCTION_SITE_URL } from "../lib/siteUrl";

function fail(message: string): never {
  console.error(`FAIL ${message}`);
  process.exit(1);
}

function assert(condition: unknown, message: string) {
  if (!condition) fail(message);
}

const now = new Date("2026-08-30T10:00:00.000Z");
const goodId = "50e8decd-635a-46f7-908e-2ac1fddf8ac6";

assert(isPublicListingSitemapId(goodId), "uuid accepted");
assert(!isPublicListingSitemapId(null), "null id rejected");
assert(!isPublicListingSitemapId(""), "empty id rejected");
assert(!isPublicListingSitemapId("draft"), "non-uuid rejected");

assert(
  !isActivePublicListingRow({
    id: goodId,
    status: "draft",
    is_seed: false,
  }),
  "draft excluded",
);
assert(
  !isActivePublicListingRow({
    id: goodId,
    status: "active",
    is_seed: true,
  }),
  "seed excluded",
);
assert(
  isActivePublicListingRow({
    id: goodId,
    status: "active",
    is_seed: false,
  }),
  "active public included",
);

const entries = buildListingSitemapEntries(
  [
    null,
    { id: null, status: "active", is_seed: false },
    { id: goodId, status: "active", is_seed: false, created_at: "not-a-date" },
    { id: goodId, status: "inactive", is_seed: false },
    { id: "x", status: "active", is_seed: false },
  ],
  PRODUCTION_SITE_URL,
  now,
);

assert(entries.length === 1, "malformed rows skipped, one valid remains");
assert(
  entries[0].url === `${PRODUCTION_SITE_URL}/ro/anunt/${goodId}`,
  "canonical listing url",
);
assert(
  sitemapLastModified("not-a-date", now).getTime() === now.getTime(),
  "invalid date falls back",
);
assert(
  sitemapLastModified("2026-12-01T08:00:00.000Z", now).toISOString() === "2026-12-01T08:00:00.000Z",
  "listing lastModified keeps the database date",
);

const staticEntries = buildStaticSitemapEntries(PRODUCTION_SITE_URL, now);
const staticUrls = staticEntries.map((entry) => entry.url);

assert(
  STATIC_LAST_MODIFIED.toISOString() === "2026-12-28T00:00:00.000Z",
  "static lastModified is the verification date",
);
assert(
  staticEntries.every((entry) => {
    const value = entry.lastModified;
    const iso = value instanceof Date ? value.toISOString() : String(value ?? "");
    const isCryptoGuide = CRYPTO_GUIDE_SLUGS.some((slug) =>
      entry.url.endsWith(`/ghid/${slug}`),
    );
    return iso === (isCryptoGuide ? CRYPTO_GUIDE_LAST_MODIFIED : STATIC_LAST_MODIFIED).toISOString();
  }),
  "static pages use the constant lastModified, not request time",
);

for (const slug of CRYPTO_GUIDE_SLUGS) {
  assert(
    staticAndCategorySitemapPaths().includes(`/ghid/${slug}`),
    `${slug} is a sitemap path`,
  );
  assert(
    staticEntries.some((e) => e.url === `${PRODUCTION_SITE_URL}/ro/ghid/${slug}`),
    `ro ${slug} present`,
  );
  assert(
    staticEntries.some((e) => e.url === `${PRODUCTION_SITE_URL}/en/ghid/${slug}`),
    `en ${slug} present`,
  );
}

const removed = [
  "/ro/cauta",
  "/en/cauta",
  "/ro/pune-anunt",
  "/en/pune-anunt",
  "/ro/posteaza-cerere",
  "/en/posteaza-cerere",
  "/bmk",
  "/dealeri",
  "/ro/bmk",
  "/en/bmk",
  "/ro/dealeri",
  "/en/dealeri",
];
for (const path of removed) {
  assert(!staticUrls.includes(`${PRODUCTION_SITE_URL}${path}`), `${path} removed from sitemap`);
}

assert(
  !staticAndCategorySitemapPaths().includes("/cauta"),
  "search path is not a sitemap path",
);
assert(
  !staticAndCategorySitemapPaths().includes("/pune-anunt"),
  "publish path is not a sitemap path",
);
assert(
  !staticAndCategorySitemapPaths().includes("/posteaza-cerere"),
  "buyer-request form is not a sitemap path",
);
assert(
  !staticAndCategorySitemapPaths().includes("/bmk"),
  "bmk path is not a sitemap path",
);
assert(
  !staticAndCategorySitemapPaths().includes("/dealeri"),
  "dealeri path is not a sitemap path",
);

assert(
  staticEntries.some((e) => e.url === `${PRODUCTION_SITE_URL}/en`),
  "en home present",
);
assert(
  staticEntries.some((e) => e.url === `${PRODUCTION_SITE_URL}/ro/anunturi`),
  "ro all-listings present",
);
assert(
  staticEntries.some((e) => e.url === `${PRODUCTION_SITE_URL}/en/anunturi`),
  "en all-listings present",
);
assert(
  staticEntries.some((e) => e.url === `${PRODUCTION_SITE_URL}/ro/media`),
  "ro media present",
);
assert(
  staticEntries.some((e) => e.url === `${PRODUCTION_SITE_URL}/en/media`),
  "en media present",
);
assert(
  staticEntries.some((e) => e.url === `${PRODUCTION_SITE_URL}/ro/servicii-media`),
  "ro servicii-media present",
);
assert(
  staticEntries.some((e) => e.url === `${PRODUCTION_SITE_URL}/en/servicii-media`),
  "en servicii-media present",
);
assert(
  staticEntries.some((e) => e.url === `${PRODUCTION_SITE_URL}/ro/tech-recomandat`),
  "ro tech catalog present",
);
assert(
  staticEntries.some((e) => e.url === `${PRODUCTION_SITE_URL}/en/tech-recomandat`),
  "en tech catalog present",
);
assert(
  staticEntries.every((e) => e.url.startsWith(PRODUCTION_SITE_URL)),
  "static urls are production canonical",
);
assert(
  !staticEntries.some((e) => e.url === `${PRODUCTION_SITE_URL}/ro/bmk`),
  "ro bmk absent",
);
assert(
  !staticEntries.some((e) => e.url === `${PRODUCTION_SITE_URL}/en/bmk`),
  "en bmk absent",
);
assert(
  !staticEntries.some((e) => e.url === `${PRODUCTION_SITE_URL}/ro/dealeri`),
  "ro dealeri absent",
);
assert(
  !staticEntries.some((e) => e.url === `${PRODUCTION_SITE_URL}/en/dealeri`),
  "en dealeri absent",
);
assert(
  !staticUrls.some((url) => /\/(?:ro\/|en\/)?(?:bmk|dealeri)(?:\/|$)/.test(url.replace(PRODUCTION_SITE_URL, ""))),
  "prefixed and unprefixed bmk/dealeri urls are absent",
);

const merged = mergeSitemapEntries(staticEntries, entries, [
  { url: "https://evil.example/leak", lastModified: now },
]);
assert(
  merged.every((e) => e.url.startsWith(PRODUCTION_SITE_URL) || e.url.includes("localhost")),
  "non-canonical urls dropped",
);
assert(merged.some((e) => e.url.includes(goodId)), "listing kept after merge");

console.log("OK sitemap");
