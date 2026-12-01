import type { TenantCode } from "@/lib/tenant/client-tenant";
import type { Lang } from "@/lib/i18n/translate";
import { PRIVACY_SECTIONS, REFUNDS_SECTIONS, type LegalSection } from "./copy";
import { REFUNDS_KR, REFUNDS_SECTIONS_KO, REFUNDS_SECTIONS_KR_EN } from "./refunds-kr";

// What /terms, /privacy and /refunds show on each site, and their search title and description.
// The pages render from here and lib/seo/__tests__/copy.test.ts checks it, so the two can't drift.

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
          description: "ilovelawyer 대한민국 서비스를 이용할 때 적용되는 약관입니다. 계정, AI 크레딧, 변호사 요청과 준거법을 확인하세요.",
        }
      : {
          title: "Terms of Service | ilovelawyer Korea",
          description: "The terms you agree to when you use ilovelawyer Korea: your account, AI credits, requesting a lawyer and Korean governing law.",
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
    description: "The terms you agree to when you use ilovelawyer in the UK: your account, chat credits, the AI chat and asking a solicitor.",
  };
}

const PRIVACY: LegalPageCopy = {
  title: "Privacy Policy",
  updated: "Last updated: [date]",
  description: "How ilovelawyer handles your information, including what you tell the AI.",
  sections: PRIVACY_SECTIONS,
};

/** Every site shows the UK policy for now; Korea needs its own (in Korean) before its page is
 * indexed. When it has one, take the site and language here, like refundsFor. */
export function privacyFor(): LegalPageCopy {
  return PRIVACY;
}

const UK_REFUNDS: LegalPageCopy = {
  title: "Refunds Policy",
  updated: "Last updated: [date]",
  description: "When and how ilovelawyer refunds chat credit top-ups.",
  sections: REFUNDS_SECTIONS,
};

/** The site's own policy: Korea's covers its AI credits under Korean law, in the visitor's language;
 * every other site gets the UK one. */
export function refundsFor(site: TenantCode, lang: Lang): LegalPageCopy {
  if (site !== "KR") return UK_REFUNDS;
  return lang === "en" ? { ...REFUNDS_KR.en, sections: REFUNDS_SECTIONS_KR_EN } : { ...REFUNDS_KR.ko, sections: REFUNDS_SECTIONS_KO };
}
