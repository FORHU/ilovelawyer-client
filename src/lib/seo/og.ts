import type { TenantCode } from "@/lib/tenant/client-tenant";
import { canonicalUrl, isProductionHost } from "./origins";

/** Each site's link-preview image (public/og, built by scripts/og/build-og.py). */
export const OG_IMAGE: Record<TenantCode, string> = { UK: "/og/uk.jpg", PH: "/og/ph.jpg", KR: "/og/kr.jpg" };

export const OG_IMAGE_SIZE = { width: 1200, height: 630 };

/** A Host header that is a plain host name with an optional port, safe to put in a URL. */
const PLAIN_HOST = /^[a-z0-9.-]+(:\d+)?$/i;

/**
 * The absolute URL of the site's preview image. Social sites need an absolute URL, and this app has
 * no metadataBase (it would make every page read the request; see lib/seo/server.ts). On a
 * production host it's the site's canonical origin (lib/seo/origins.ts); elsewhere (dev, local) the
 * host that was asked, so a preview can be tried there before production has the image.
 */
export function ogImageUrl(host: string | null | undefined, site: TenantCode): string {
  const path = OG_IMAGE[site];
  if (!host || isProductionHost(host) || !PLAIN_HOST.test(host)) return canonicalUrl(site, path);
  const name = host.split(":")[0]!.toLowerCase();
  const local = name === "localhost" || name.endsWith(".localhost") || name === "127.0.0.1";
  return `${local ? "http" : "https"}://${host.toLowerCase()}${path}`;
}

/** openGraph.images and twitter.images for a page on `site`. `alt` describes the image to someone
 * who can't see it: the page's title. */
export function ogImages(host: string | null | undefined, site: TenantCode, alt: string) {
  const url = ogImageUrl(host, site);
  return {
    openGraph: [{ url, ...OG_IMAGE_SIZE, alt }],
    twitter: [{ url, alt }],
  };
}
