import { PRIVACY_SECTIONS, SUPPORT_EMAIL, type LegalSection } from "./copy";
import { PRIVACY_PH } from "./privacy-ph";
import { koreanPrivacyInformation } from "./privacy-kr";
import type { TenantCode } from "@/lib/tenant/client-tenant";
import type { Lang } from "@/lib/i18n/translate";

export interface PrivacyNotice {
  /** Recorded with the user's consent once FORHU/ilovelawyer-api#718 stores it. */
  version: string;
  title: string;
  description: string;
  updated: string;
  sections: LegalSection[];
}

/** The UK draft that has been live since launch. Its placeholders go once the UK text is released (#207). */
export const PRIVACY_UK: PrivacyNotice = {
  version: "uk-draft",
  title: "Privacy Policy",
  description: "How ilovelawyer handles your information, including what you tell the AI.",
  updated: "Last updated: [date]",
  sections: PRIVACY_SECTIONS,
};

/**
 * Each site's own notice, per language; null while its text is with counsel. Every site must have an
 * entry (a missing one fails typecheck), and no site may borrow another's. KR has bilingual
 * interim information while its final policy is being prepared.
 */
type SiteNotices = Record<"en", PrivacyNotice> & Partial<Record<Lang, PrivacyNotice>>;

export const PRIVACY_NOTICES: Record<TenantCode, SiteNotices | null> = {
  UK: { en: PRIVACY_UK },
  PH: PRIVACY_PH && { en: PRIVACY_PH },
  KR: { ko: koreanPrivacyInformation("ko"), en: koreanPrivacyInformation("en") },
};

const PREPARING: Record<Lang, PrivacyNotice> = {
  en: {
    version: "preparing",
    title: "Privacy Policy",
    description: "Our privacy notice for this site is being prepared.",
    updated: "Coming soon",
    sections: [
      {
        title: "This notice is being prepared",
        blocks: [`We're finalising the privacy notice for this site with our lawyers and will publish it here before you can sign up. Questions about your data in the meantime: ${SUPPORT_EMAIL}.`],
      },
    ],
  },
  ko: {
    version: "preparing",
    title: "개인정보처리방침",
    description: "이 사이트의 개인정보처리방침을 준비하고 있습니다.",
    updated: "곧 게시됩니다",
    sections: [
      {
        title: "개인정보처리방침을 준비하고 있습니다",
        blocks: [`이 사이트의 개인정보처리방침을 법률 검토 중이며, 가입을 받기 전에 이곳에 게시합니다. 그동안 개인정보에 관한 문의는 ${SUPPORT_EMAIL}로 보내 주세요.`],
      },
    ],
  },
};

/** The site's own notice in the visitor's language, else the site's own English, else "being prepared".
 * Never another site's text. */
export function privacyFor(site: TenantCode, lang: Lang): PrivacyNotice {
  const own = PRIVACY_NOTICES[site];
  return own?.[lang] ?? own?.en ?? PREPARING[lang];
}
