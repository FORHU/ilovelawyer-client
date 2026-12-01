import type { MetadataRoute } from "next";
import { siteForHost } from "@/lib/tenant/resolve-host";
import { canonicalUrl, isCanonicalHost, isProductionHost } from "./origins";
import { indexablePaths } from "./indexable";

/** Never crawled on any host: private documents, the signed-in app and onboarding. Sign-in pages
 * aren't listed: they carry `noindex`, which a crawler can only see if it may fetch them. */
export const PRIVATE_PATHS = ["/files/", "/cases", "/lawyers", "/settings", "/payments", "/start", "/api/"];

/**
 * robots.txt for the host it's served on. Dev, staging and local hosts shut crawlers out entirely.
 * A production host lets them in except for PRIVATE_PATHS, and a site's canonical host also names
 * its sitemap (the apex doesn't: its pages point their canonical at the UK site's host).
 */
export function robotsFor(host: string | null | undefined): MetadataRoute.Robots {
  if (!isProductionHost(host)) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: "/", disallow: PRIVATE_PATHS },
    ...(isCanonicalHost(host) ? { sitemap: canonicalUrl(siteForHost(host), "/sitemap.xml") } : {}),
  };
}

/**
 * The sitemap for the host it's served on: the pages its site indexes (lib/seo/indexable.ts), on
 * the site's canonical origin. Empty on any other host. No lastModified: a date that isn't kept
 * accurate is worse for crawlers than none.
 */
export function sitemapFor(host: string | null | undefined): MetadataRoute.Sitemap {
  if (!isCanonicalHost(host)) return [];
  const site = siteForHost(host);
  return indexablePaths(site).map((path) => ({ url: canonicalUrl(site, path) }));
}
