import { TENANT_CODES, type TenantCode } from "@/lib/tenant/client-tenant";

/**
 * Where each site lives for search engines. Each site has one canonical production origin, its own
 * `*-client.ilovelawyer.com` host (lib/tenant/resolve-host.ts). Every indexed page names its URL
 * there, so the same page served on another host (the apex, which shows the UK site) is never
 * indexed twice.
 *
 * To move a site to another domain, change it here: robots.txt, the sitemaps and every canonical
 * follow.
 */
export const CANONICAL_ORIGINS: Record<TenantCode, string> = {
  UK: "https://uk-client.ilovelawyer.com",
  PH: "https://ph-client.ilovelawyer.com",
  KR: "https://kr-client.ilovelawyer.com",
};

/** Production hosts that aren't a site's canonical one but still serve real visitors: the apex the
 * UK deploy is served on (deploy-uk.yml), and www, which redirects to it. Their pages may be
 * crawled, and point their canonical at the UK site. Every other host (dev, staging, local) is kept
 * out of search entirely. */
const OTHER_PRODUCTION_HOSTS = ["ilovelawyer.com", "www.ilovelawyer.com"];

const hostOf = (origin: string) => new URL(origin).host;

const CANONICAL_HOSTS = new Set(TENANT_CODES.map((site) => hostOf(CANONICAL_ORIGINS[site])));
const PRODUCTION_HOSTS = new Set([...CANONICAL_HOSTS, ...OTHER_PRODUCTION_HOSTS]);

/** A Host header's name, lower-cased and without its port. */
export function normalizeHost(host: string | null | undefined): string {
  return (host ?? "").split(":")[0]!.trim().toLowerCase();
}

/** Whether search engines may index pages on this host at all. False for dev, staging and local. */
export function isProductionHost(host: string | null | undefined): boolean {
  return PRODUCTION_HOSTS.has(normalizeHost(host));
}

/** Whether this host is one site's canonical origin, the one its sitemap is served from. */
export function isCanonicalHost(host: string | null | undefined): boolean {
  return CANONICAL_HOSTS.has(normalizeHost(host));
}

/** The absolute URL of `path` on the site's canonical origin. */
export function canonicalUrl(site: TenantCode, path: string): string {
  return new URL(path, CANONICAL_ORIGINS[site]).toString();
}
