// Shared by next.config.ts (headers(), which can't import modules that use the @/ alias) and the
// tests. Kept dependency-free so both can import it.

/**
 * The hosted dev and staging hosts, as a regex Next matches against the request's Host header (its
 * port removed, anchored at both ends): `*-dev.ilovelawyer.com` (deploy-dev.yml) and
 * `app.ilovelawyer.com`. Every response on one of them carries `X-Robots-Tag: noindex`.
 *
 * Only names that can never reach production. Local names (localhost, *.localhost) are left out on
 * purpose: if a proxy ever forwarded production with a local Host, the header would take every
 * production page out of search. Local pages are noindex by their meta tag anyway.
 */
export const DEV_HOST_PATTERN = String.raw`(?:[a-z0-9-]+-dev\.ilovelawyer\.com|app\.ilovelawyer\.com)`;
