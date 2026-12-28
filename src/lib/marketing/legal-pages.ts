import type { TenantCode } from "@/lib/tenant/client-tenant";
import type { Lang } from "@/lib/i18n/translate";
import { REFUNDS_SECTIONS, type LegalSection } from "./copy";
import { REFUNDS_KR, REFUNDS_SECTIONS_KO, REFUNDS_SECTIONS_KR_EN } from "./refunds-kr";
import { REFUNDS_PH, REFUNDS_SECTIONS_PH } from "./refunds-ph";

// What /terms and /refunds show on each site, and their search title and description (/privacy's
// is in ./privacy.ts). The pages render from here and lib/seo/__tests__/copy.test.ts checks it, so
// the two can't drift.

export interface LegalPageSeo {
  /** The whole <title>, brand included. */
  title: string;
  description: string;
}

export interface LegalPageCopy {
  title: string;
  updated: string;
  description: string;
  sections: LegalSection[];
}

/** /terms' search title and description. The page itself renders lib/auth/terms.ts, the same text
 * as the sign-up dialog. */
export function termsSeo(site: TenantCode, lang: Lang): LegalPageSeo {
  if (site === "KR") {
    return lang === "ko"
      ? {
          title: "이용약관 | ilovelawyer 대한민국",
          description: "ilovelawyer 대한민국 서비스를 이용할 때 적용되는 약관입니다. 계정, 사건, 변호사 요청과 준거법을 확인하세요.",
        }
      : {
          title: "Terms of Service | ilovelawyer Korea",
          description: "The terms you agree to when you use ilovelawyer Korea: your account, your cases, requesting a lawyer and Korean governing law.",
        };
  }
  if (site === "PH") {
    return {
      title: "Terms of Service | ilovelawyer Philippines",
      description: "The terms you agree to when you use ilovelawyer in the Philippines: your account, your cases and documents, and Philippine governing law.",
    };
  }
  return {
    title: "Terms of Service | ilovelawyer UK",
    description: "The terms you agree to when you use ilovelawyer in the UK: your account, the AI chat and asking a solicitor.",
  };
}

const UK_REFUNDS: LegalPageCopy = {
  title: "Refunds Policy",
  updated: "Last updated: 28 December 2026",
  description: "When and how ilovelawyer refunds AI credits bought in the past, and where to complain anywhere in the UK.",
  sections: REFUNDS_SECTIONS,
};

const PH_REFUNDS: LegalPageCopy = { ...REFUNDS_PH, sections: REFUNDS_SECTIONS_PH };

/** Each site's own policy, under its own law: Korea's in the visitor's language, the Philippines'
 * and the UK's in English. No site falls back to another's (#446). */
export function refundsFor(site: TenantCode, lang: Lang): LegalPageCopy {
  switch (site) {
    case "KR":
      return lang === "en" ? { ...REFUNDS_KR.en, sections: REFUNDS_SECTIONS_KR_EN } : { ...REFUNDS_KR.ko, sections: REFUNDS_SECTIONS_KO };
    case "PH":
      return PH_REFUNDS;
    case "UK":
      return UK_REFUNDS;
  }
}
