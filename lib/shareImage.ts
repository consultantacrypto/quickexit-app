import { getSiteUrl } from "@/lib/siteUrl";

/**
 * Default social share image. Swap `public/og-share.png` (keep this path)
 * when the wordmark is redesigned. Current file is logo v2 (`og-1200x630.png`).
 */
export const DEFAULT_SHARE_IMAGE_PATH = "/og-share.png";
export const DEFAULT_SHARE_IMAGE_WIDTH = 1200;
export const DEFAULT_SHARE_IMAGE_HEIGHT = 630;
export const DEFAULT_SHARE_IMAGE_ALT = "Quick Exit";
export const DEFAULT_SHARE_IMAGE_TYPE = "image/png";

/**
 * Preview HTML must point at an image this deployment actually serves.
 * Staging aliases and production keep using getSiteUrl().
 */
function shareImageOrigin(): string {
  if (process.env.VERCEL_ENV === "preview") {
    const host = process.env.VERCEL_URL?.trim()
      .replace(/^https?:\/\//, "")
      .replace(/\/+$/, "");
    if (host) return `https://${host}`;
  }
  return getSiteUrl();
}

export function defaultShareImageUrl(): string {
  return `${shareImageOrigin()}${DEFAULT_SHARE_IMAGE_PATH}`;
}

export function defaultShareImage() {
  return {
    url: defaultShareImageUrl(),
    width: DEFAULT_SHARE_IMAGE_WIDTH,
    height: DEFAULT_SHARE_IMAGE_HEIGHT,
    alt: DEFAULT_SHARE_IMAGE_ALT,
    type: DEFAULT_SHARE_IMAGE_TYPE,
  };
}
