import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { apexAssetRedirects } from "./lib/seoRedirects";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  async redirects() {
    // Apex page paths are 308'd in middleware (locale included, one hop).
    // These cover only paths the middleware matcher does not see.
    return apexAssetRedirects();
  },
  async rewrites() {
    return {
      // afterFiles: public/bmk/*.png is served first; only the page path is rewritten.
      afterFiles: [
        { source: "/bmk", destination: "/ro/bmk" },
        { source: "/bmk/", destination: "/ro/bmk" },
        { source: "/dealeri", destination: "/ro/dealeri" },
        { source: "/dealeri/", destination: "/ro/dealeri" },
      ],
    };
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "geywuzwbzecknokvnins.supabase.co",
        pathname: "/**",
      },
      {
        // Public Cloudflare R2 bucket used for listing photos.
        // Exact host only: r2.dev is multi-tenant, so a wildcard would let
        // /_next/image optimize any public bucket.
        protocol: "https",
        hostname: "pub-a59ba04ade6e43e4a85828560315c867.r2.dev",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "i.ytimg.com",
        pathname: "/vi/**",
      },
    ],
  },
};

export default withNextIntl(nextConfig);
