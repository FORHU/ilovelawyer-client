import type { MetadataRoute } from "next";
import { siteForHost } from "@/lib/tenant/resolve-host";
import { canonicalUrl, isCanonicalHost } from "./origins";
import { indexablePaths } from "./indexable";

/** Never crawled on any host: private documents, the signed-in app and onboarding. Sign-in pages
 * aren't listed: they carry `noindex`, which a crawler can only see if it may fetch them. */
export const PRIVATE_PATHS = ["/files/", "/cases", "/lawyers", "/settings", "/payments", "/start", "/api/"];

/**
 * robots.txt for the host it's served on. Every host lets crawlers in except for PRIVATE_PATHS; only
 * a site's canonical host names its sitemap (the apex's pages point their canonical at the UK site,
 * and nothing on dev, staging or local is meant to be found).
 *
 * Dev and staging are not shut out with `Disallow: /` on purpose. Their pages say `noindex` (the
 * meta tag, lib/seo/page-seo.ts, and the X-Robots-Tag header, next.config.ts), and a crawler can
 * only read that on a page it may fetch. Blocked, a dev URL Google found before would stay in its
 * results; allowed, Google reads the noindex and drops it.
 * https://developers.google.com/search/docs/crawling-indexing/block-indexing
 */
export function robotsFor(host: string | null | undefined): MetadataRoute.Robots {
  const rules = { userAgent: "*", allow: "/", disallow: PRIVATE_PATHS };
  if (!isCanonicalHost(host)) return { rules };
  return { rules, sitemap: canonicalUrl(siteForHost(host), "/sitemap.xml") };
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
