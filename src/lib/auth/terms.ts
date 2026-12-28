import type { TenantCode } from "@/lib/tenant/client-tenant";
import type { Lang } from "@/lib/i18n/translate";
import { KO_BASE_SECTIONS, KO_EFFECTIVE, KO_GOVERNING_LAW } from "./terms-ko";

// The client app's own Terms of Service — not the lawyer Terms ilovelawyer-app shows.
// DRAFT pending legal review. Whenever this text materially changes, bump CLIENT_TERMS_VERSION in
// ilovelawyer-api/src/constants/auth.constants.ts (and the copy below): the API records which
// version each client account agreed to at signup.
export const CLIENT_TERMS_VERSION = "client-2026-12-free-ai-chat";

export interface TermsSection {
  number: string;
  title: string;
  paragraphs: string[];
  bullets?: string[];
  prohibited?: string[];
  quote?: string;
}

export interface ClientTerms {
  title: string;
  effectiveDate: string;
  sections: TermsSection[];
}

const EFFECTIVE = "Effective Date: October 20, 2026.";
/** The UK site writes its dates day first, as the rest of its pages do (#446). */
const EFFECTIVE_UK = "Effective Date: 20 October 2026.";

/** Who Section 02 says can take a look at a case (its {ASK_A_LAWYER}): "solicitor" is the UK's word. KR's matches the
 * Korean (terms-ko.ts); PH's matches its Section 06. */
const ASK_A_LAWYER: Record<TenantCode, string> = {
  UK: "You can ask a registered solicitor to take a look.",
  PH: "You can ask a verified lawyer to take a look.",
  KR: "You can ask a lawyer registered with the Korean Bar Association to take a look.",
};

// No KR entry yet: a Korean client sees the generic governing-law paragraph until the Korean Terms
// are written (and CLIENT_TERMS_VERSION in the API is bumped with them).
const GOVERNING_LAW: Partial<Record<TenantCode, { label: string; paragraphs: string[] }>> = {
  PH: {
    label: "Republic of the Philippines",
    paragraphs: [
      "These Terms are governed by the laws of the Republic of the Philippines. Any dispute arising from them or from your use of the Platform will be brought before the proper courts of the Philippines.",
      "We process your personal information in line with the Data Privacy Act of 2012 (Republic Act No. 10173) and its implementing rules.",
    ],
  },
  UK: {
    label: "England and Wales",
    paragraphs: [
      "These Terms are governed by the laws of England and Wales. Any dispute arising from them or from your use of the Platform will be decided by the courts of England and Wales, unless the law where you live gives you the right to bring it there.",
      "We process your personal information in line with the UK GDPR and the Data Protection Act 2018. Nothing in these Terms affects your statutory rights as a consumer.",
    ],
  },
  // DRAFT pending review by Korean counsel. The KR site is new, so adding it changes nothing a UK or
  // PH client agreed to and needs no new CLIENT_TERMS_VERSION; bump it if this text changes after a
  // KR client has agreed to it.
  KR: {
    label: "Republic of Korea",
    paragraphs: [
      "These Terms are governed by the laws of the Republic of Korea. Any dispute arising from them or from your use of the Platform will be brought before the competent courts of the Republic of Korea, unless the law gives you the right to bring it elsewhere.",
      "We process your personal information in line with the Personal Information Protection Act. Your account, cases and documents may be stored and processed outside Korea, on servers in Singapore and the United Kingdom and by the AI service providers named in the Privacy Policy. The Privacy Policy explains what is transferred, to whom and to which countries, why and for how long, and how to refuse the transfer.",
    ],
  },
};

const BASE_SECTIONS: TermsSection[] = [
  {
    number: "Section 01",
    title: "Acceptance of Terms",
    paragraphs: [
      "These Terms apply to your use of the ilovelawyer client app (\"the Platform\"). By creating an account you confirm that you have read them and agree to be bound by them.",
      "We may update these Terms. When a change is significant we will tell you before it takes effect and ask you to agree to the new version. If you don't agree, you can close your account.",
    ],
  },
  {
    number: "Section 02",
    title: "What ilovelawyer Is",
    paragraphs: [
      "ilovelawyer helps you understand a legal problem. Its AI organises the facts and documents you give it and gives general legal information, not legal advice about your case. {ASK_A_LAWYER}",
      "The AI's answers are legal information, not legal advice, and they can be wrong or incomplete. Using the Platform does not create a lawyer-client relationship. That relationship starts only when a lawyer accepts your request and agrees the terms of their help with you.",
    ],
    quote:
      "If you face a deadline, a hearing, or a risk to your safety, contact a lawyer or the proper authorities directly. Don't wait for an answer here.",
  },
  {
    number: "Section 03",
    title: "Your Account",
    paragraphs: ["You need an account to open cases. You must be at least 18 years old to create one."],
    bullets: [
      "Give accurate details and keep them up to date.",
      "Keep your password to yourself. You are responsible for what happens under your account.",
      "Tell us straight away if you think someone else has used it.",
      "One account per person. Accounts can't be shared or transferred.",
    ],
  },
  {
    number: "Section 04",
    title: "Cases and Payment",
    paragraphs: [
      "Creating a case is free, and so is asking the AI about it. To keep the service running smoothly for everyone, we may briefly limit how many messages you can send in a short time. Attaching documents and requesting a lawyer are free too.",
      "If you bought AI credits in the past, the Refunds Policy and your rights under consumer law continue to apply to that purchase.",
    ],
  },
  {
    number: "Section 05",
    title: "AI Processing",
    paragraphs: [
      "To answer you, the Platform's AI reads the questions you ask and the documents you add to a case. AI processing is on by default. By agreeing to these Terms you consent to it.",
      "You can switch AI processing off in your account settings. While it is off, the AI can't answer questions or read new documents. Switching it off doesn't delete answers you already received.",
      "Check important answers before you rely on them, and ask a lawyer when the outcome matters.",
    ],
  },
  {
    number: "Section 06",
    title: "Requesting a Lawyer",
    paragraphs: [
      "Requesting a lawyer for a case is free. Verified lawyers review requests and decide whether to accept them. We can't promise that a lawyer will accept yours, or how quickly.",
      "Lawyers on the Platform are independent professionals, not ilovelawyer employees. You agree their fees and the scope of their help with them. You pay them directly. ilovelawyer takes no part of their fee. When a lawyer accepts, they can see the case details and documents you have shared in that case.",
    ],
  },
  {
    number: "Section 07",
    title: "Your Documents and Privacy",
    paragraphs: [
      "You keep ownership of everything you upload. You give us permission to store and process it only to run the Platform for you, including the AI processing described above.",
      "Only upload documents you have the right to share. You can delete a case and its documents at any time. Our Privacy Policy explains what we collect, how long we keep it, and your rights.",
    ],
  },
  {
    number: "Section 08",
    title: "Acceptable Use",
    paragraphs: ["You agree not to use the Platform to:"],
    prohibited: [
      "Create fake or misleading documents, or deceive a court, an authority, or another person.",
      "Harass, threaten, or expose the private information of the other party or anyone else.",
      "Copy, scrape, or reverse engineer the Platform or its AI.",
      "Break the law or help someone else do so.",
    ],
  },
  {
    number: "Section 09",
    title: "Suspension and Closing Your Account",
    paragraphs: [
      "You can close your account at any time from your account settings. We may suspend or close an account that breaks these Terms. Where we can, we will tell you why first.",
      "When an account closes, we delete its cases and documents after the grace period described in the Privacy Policy, except for records the law requires us to keep.",
    ],
  },
];

// The KR site's English for the sections Korean consumer law needs worded differently (#178): a
// deletion is a request with a 30-day grace period, not a promise to delete "at any time", and says
// what stays; unused paid credits are refunded automatically once a closure is final, as the KR
// Refunds Policy (refunds-kr.ts) says. terms-ko.ts is the Korean of these. UK and PH keep BASE_SECTIONS.
// DRAFT pending review by Korean counsel.
const KR_EN_PARAGRAPHS: Record<string, string[]> = {
  "Section 06": ["Requesting a lawyer is free. Only the lawyer you choose receives your consultation area. The lawyer may see the names you provide for a conflict check with your agreement. The lawyer receives the agreed case materials only after approving the request.", "Lawyers are independent professionals. You agree the scope and fees directly with your lawyer."],
  "Section 04": [
    "Creating a case is free. Asking the AI about your case is also free. To keep the service running smoothly for everyone, we may briefly limit how many messages you can send in a short time. Attaching documents and requesting a lawyer are free.",
    "Previously purchased credits remain tied to the case they were bought for. The Refunds Policy, the section of these Terms on suspension and closing your account, and your rights under consumer law continue to apply to those purchases.",
  ],
  "Section 07": [
    "You keep ownership of everything you upload. You give us permission to store and process it only to run the Platform for you, including the AI processing described above.",
    "Only upload documents you have the right to share. You can ask us to delete a case and its documents. A deletion takes effect after a 30-day grace period, and you can cancel it before then.",
    "After a deletion, some information may remain: records the law requires us to keep (for example, contract, cancellation and payment records, kept for 5 years under the Act on the Consumer Protection in Electronic Commerce), copies in our backups until their regular cycle ends, and the case details and documents a lawyer who accepted your request has already received. That lawyer may keep their copy as the law and their professional duties require, and we can't delete it.",
    "Our Privacy Policy explains what we collect, how long we keep it, and your rights.",
  ],
  "Section 09": [
    "You can ask to close your account from your account settings. Any open lawyer request must be withdrawn or ended first. Closing starts a 30-day grace period, and signing in again during it cancels the closure. We may suspend or close an account that breaks these Terms. Where we can, we will tell you why first.",
    "When the grace period ends, the closure is final and we delete the account's cases and documents, except for what the section on your documents and privacy says may remain.",
    "When the closure is final, we automatically refund your unused paid credits to your original payment method, based on the amount you actually paid, as the Refunds Policy explains. Credits included free with a case aren't refunded. If you cancel the closure during the grace period, your credits stay. A cancellation within 7 days of purchase is handled under the Refunds Policy whether or not you close your account.",
    "If we close an account because it broke these Terms, we still refund its unused paid credits on the same basis. Amounts linked to fraudulent payments or payment disputes are reviewed separately.",
  ],
};

/** The Terms for the client app on `tenant`'s site. Governing law follows the Tenant; with none
 * (an unmapped host), the section names the law of the site the account was opened on. In Korean
 * on the KR site when the page is (terms-ko.ts); the English is what's agreed to everywhere else. */
export function getClientTerms(tenant: TenantCode | null, lang: Lang = "en"): ClientTerms {
  if (tenant === "KR" && lang === "ko") {
    return {
      title: "이용약관",
      effectiveDate: `${KO_EFFECTIVE} 준거법: ${KO_GOVERNING_LAW.label}.`,
      sections: [...KO_BASE_SECTIONS, { number: "제10조", title: KO_GOVERNING_LAW.title, paragraphs: KO_GOVERNING_LAW.paragraphs }],
    };
  }
  const law = (tenant && GOVERNING_LAW[tenant]) || null;
  const ask = ASK_A_LAWYER[tenant ?? "UK"];
  const base = BASE_SECTIONS.map((s) => ({
    ...s,
    paragraphs: ((tenant === "KR" && KR_EN_PARAGRAPHS[s.number]) || s.paragraphs).map((p) => p.replace("{ASK_A_LAWYER}", ask)),
  }));
  const effective = tenant === "UK" ? EFFECTIVE_UK : EFFECTIVE;
  return {
    title: "Terms of Service",
    effectiveDate: law ? `${effective} Governing law: ${law.label}.` : effective,
    sections: [
      ...base,
      {
        number: "Section 10",
        title: "Governing Law",
        paragraphs: law?.paragraphs ?? [
          "These Terms are governed by the laws of the country of the ilovelawyer site where you opened your account, and disputes go before the courts of that country.",
        ],
      },
    ],
  };
}
