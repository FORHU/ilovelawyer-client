import type { TenantCode } from "@/lib/tenant/client-tenant";

/** Every page a signed-out visitor can open. Everything else (sign-in, onboarding, the signed-in
 * app, /files) is never indexed on any site. */
export const PUBLIC_PATHS = ["/", "/terms", "/privacy", "/refunds"] as const;

export type PublicPath = (typeof PUBLIC_PATHS)[number];

/**
 * Which public pages each site lets search engines index. A page set to true is listed in the site's
 * sitemap and has `index, follow`. One set to false has `noindex, follow` and stays out of the
 * sitemap, but is still crawlable, so turning it on later only means flipping it here.
 *
 * Off for now, until the page is ready (lib/seo/__tests__/copy.test.ts refuses one with a placeholder):
 * - UK /refunds: its text still has [DECISION] placeholders.
 * - UK /privacy: an interim notice.
 * - KR /privacy: shows the UK policy, in English.
 * - PH: every page, until the site opens.
 */
export const INDEXABLE: Record<TenantCode, Record<PublicPath, boolean>> = {
  UK: { "/": true, "/terms": true, "/privacy": false, "/refunds": false },
  KR: { "/": true, "/terms": true, "/privacy": false, "/refunds": true },
  PH: { "/": false, "/terms": false, "/privacy": false, "/refunds": false },
};

export function isIndexable(site: TenantCode, path: PublicPath): boolean {
  return INDEXABLE[site][path];
}

/** The pages a site's sitemap lists. */
export function indexablePaths(site: TenantCode): PublicPath[] {
  return PUBLIC_PATHS.filter((path) => INDEXABLE[site][path]);
}
