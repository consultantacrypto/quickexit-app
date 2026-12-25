/**
 * Default social share image must exist at 1200x630 and metadata must not
 * point at the missing /logo.png URL.
 * CI-safe: no network, no database.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

function fail(message: string): never {
  console.error(`FAIL ${message}`);
  process.exit(1);
}

function assert(condition: unknown, message: string) {
  if (!condition) fail(message);
}

function pngSize(buf: Buffer): { width: number; height: number } {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  assert(buf.subarray(0, 8).equals(signature), "og-share.png is a PNG");
  assert(buf.subarray(12, 16).toString("ascii") === "IHDR", "PNG IHDR chunk is present");
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

const imagePath = resolve("public/og-share.png");
const image = readFileSync(imagePath);
const { width, height } = pngSize(image);
assert(width === 1200 && height === 630, `og-share.png is 1200x630, got ${width}x${height}`);
assert(image.length < 8 * 1024 * 1024, "og-share.png stays under the Open Graph 8MB limit");

const files = [
  "lib/seo.ts",
  "lib/shareImage.ts",
  "app/[locale]/layout.tsx",
  "app/[locale]/anunt/[id]/page.tsx",
  "app/[locale]/dealeri/page.tsx",
  "app/[locale]/wallets/[slug]/page.tsx",
  "app/components/StructuredData.tsx",
];

for (const file of files) {
  const source = readFileSync(resolve(file), "utf8");
  assert(!source.includes("/logo.png"), `${file} does not reference /logo.png`);
}

const share = readFileSync(resolve("lib/shareImage.ts"), "utf8");
assert(share.includes('DEFAULT_SHARE_IMAGE_PATH = "/og-share.png"'), "share image path is the single swap point");
assert(share.includes("DEFAULT_SHARE_IMAGE_WIDTH = 1200"), "share image width constant");
assert(share.includes("DEFAULT_SHARE_IMAGE_HEIGHT = 630"), "share image height constant");

const seo = readFileSync(resolve("lib/seo.ts"), "utf8");
assert(seo.includes("defaultShareImage()"), "default page metadata uses the share image helper");

console.log("PASS assert-share-image");
