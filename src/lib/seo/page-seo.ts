import type { Metadata } from "next";
import type { TenantCode } from "@/lib/tenant/client-tenant";
import { canonicalUrl, isProductionHost } from "./origins";
import { isIndexable, type PublicPath } from "./indexable";

/** For a page that is never indexed: sign-in, onboarding, the signed-in app. `follow` so links on it
 * still count. */
export const NOINDEX: Metadata["robots"] = { index: false, follow: true };

/** For a page whose URL carries a secret (a reset token): neither indexed nor followed. */
export const NOINDEX_NOFOLLOW: Metadata["robots"] = { index: false, follow: false };

export interface PublicPageSeo {
  robots: Metadata["robots"];
  /** Set only on a page that is indexed: a noindex page with a canonical sends mixed signals. */
  alternates?: Metadata["alternates"];
  /** The canonical URL, for openGraph.url. Undefined when the page isn't indexed. */
  url?: string;
}

/**
 * The robots and canonical of a public page (lib/seo/indexable.ts) as requested on `host`. Indexed
 * only on a production host and only where the site turns the page on; then its canonical is the
 * site's own origin, whichever host served it.
 */
export function publicPageSeo(host: string | null | undefined, site: TenantCode, path: PublicPath): PublicPageSeo {
  if (!isProductionHost(host) || !isIndexable(site, path)) return { robots: NOINDEX };
  const url = canonicalUrl(site, path);
  return { robots: { index: true, follow: true }, alternates: { canonical: url }, url };
}
