import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/siteUrl";

const LOCALES = ["ro", "en"] as const;

export const ROBOTS_PRIVATE_PATHS = [
  "/api",
  "/dashboard",
  "/hq-admin",
  "/auth",
  "/negociere",
  "/editeaza-anunt",
  "/trimite-oferta",
] as const;

export const ROBOTS_OPENAI_AGENTS = ["OAI-SearchBot", "ChatGPT-User", "GPTBot"] as const;

function localizedPrivateDisallow(): string[] {
  return LOCALES.flatMap((locale) =>
    ROBOTS_PRIVATE_PATHS.map((path) => `/${locale}${path}`),
  );
}

export function robotsDisallowPaths(): string[] {
  return [...ROBOTS_PRIVATE_PATHS, ...localizedPrivateDisallow()];
}

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getSiteUrl();
  const disallow = robotsDisallowPaths();

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow,
      },
      ...ROBOTS_OPENAI_AGENTS.map((userAgent) => ({
        userAgent,
        allow: "/" as const,
        disallow,
      })),
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
