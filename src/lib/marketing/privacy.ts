import { PRIVACY_SECTIONS, type LegalSection } from "./copy";
import { PRIVACY_PH } from "./privacy-ph";
import { koreanPrivacyInformation } from "./privacy-kr";
import type { TenantCode } from "@/lib/tenant/client-tenant";
import type { Lang } from "@/lib/i18n/translate";
import { privacySiteForHost } from "@/lib/tenant/resolve-host";
import type { KrAiTransferNotice } from "@/lib/consent/kr-ai";

export interface PrivacyNotice {
  /** Recorded with the user's consent once FORHU/ilovelawyer-api#718 stores it. */
  version: string;
  title: string;
  description: string;
  updated: string;
  sections: LegalSection[];
}

/** The revision identifies this interim text for UK clients. */
export const PRIVACY_UK: PrivacyNotice = {
  version: "uk-client-interim-2026-12-01",
  title: "Privacy Policy",
  description: "How ilovelawyer handles your information, including what you tell the AI.",
  updated: "Interim notice - Updated 1 December 2026",
  sections: PRIVACY_SECTIONS,
};

/** Every market has its own English text and can supply additional languages. */
type SiteNotices = Record<"en", PrivacyNotice> & Partial<Record<Lang, PrivacyNotice>>;

export const PRIVACY_NOTICES: Record<TenantCode, SiteNotices> = {
  UK: { en: PRIVACY_UK },
  PH: { en: PRIVACY_PH },
  KR: { ko: koreanPrivacyInformation("ko"), en: koreanPrivacyInformation("en") },
};

export function privacyFor(site: TenantCode, lang: Lang, notice?: KrAiTransferNotice | null): PrivacyNotice {
  if (site === "KR" && notice) return koreanPrivacyInformation(lang, notice);
  const own = PRIVACY_NOTICES[site];
  return own[lang] ?? own.en;
}

/** Dismissal records the revision actually readable at this host's /privacy. */
export function reviewableVersion(host: string | null, accountSite: string | undefined, lang: Lang, current?: string | null) {
  const site = privacySiteForHost(host);
  if (!site || site !== accountSite) return null;
  const version = privacyFor(site, lang).version;
  return version && version !== "preparing" && version === current ? version : null;
}
