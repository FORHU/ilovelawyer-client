import type { Lang } from "./translate";
import type { TenantCode } from "@/lib/tenant/client-tenant";

/** The cookie that remembers a visitor's language choice. A cookie, not localStorage, so the server
 * renders the chosen language on the first paint. Each site is its own host, so each keeps its own. */
export const LANG_COOKIE = "lang";

/** The language the visitor was reading on ilovelawyer.com (ilovelawyer-web), which it shares with
 * the sites under it. A choice made on the site itself wins. */
export const SHARED_LANG_COOKIE = "gw-lang";

/** The languages each site offers, its own first (the default). Only KR has a choice. */
export const SITE_LANGS: Record<TenantCode, Lang[]> = { UK: ["en"], PH: ["en"], KR: ["ko", "en"] };

/** The language to show on `site` for a stored choice (the cookie's value): the choice when the
 * site offers it, else the site's own. */
export function langFor(site: TenantCode, stored: string | null | undefined): Lang {
  const offered = SITE_LANGS[site];
  return offered.find((l) => l === stored) ?? offered[0];
}

/** The chosen language in a Cookie header or document.cookie. */
export function readLangCookie(cookieHeader: string | null | undefined): string | null {
  const parts = cookieHeader?.split(/;\s*/) ?? [];
  const value = (name: string) => parts.find((part) => part.startsWith(`${name}=`))?.slice(name.length + 1);
  const chosen = value(LANG_COOKIE) ?? value(SHARED_LANG_COOKIE);
  return chosen ? decodeURIComponent(chosen) : null;
}
