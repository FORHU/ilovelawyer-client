// The Philippine site's Refunds Policy (#446). It keeps the UK page's commercial terms for AI credits
// bought in the past, without the UK's consumer law, solicitors or complaints bodies. DRAFT: a
// Philippine lawyer reviews it before the site opens. The UK page stays in copy.ts.

import { COMPANY, CREDIT_EXPIRY, SUPPORT_EMAIL, type LegalSection } from "./copy";

export const REFUNDS_PH = {
  title: "Refunds Policy",
  updated: "Last updated: 28 December 2026",
  description: "When and how ilovelawyer Philippines refunds AI credits bought in the past, and where to raise a complaint.",
} as const;

export const REFUNDS_SECTIONS_PH: LegalSection[] = [
  {
    title: "1. What this covers",
    blocks: [
      "Creating a case is free. ilovelawyer no longer sells AI credits: this policy covers AI credits bought in the past.",
      "If you agree a fee with a lawyer, that fee falls under your own agreement with the lawyer and is not covered by this policy.",
    ],
  },
  {
    title: "2. AI credits bought in the past",
    blocks: [`Unused credits can be refunded within 14 days of purchase. Credits that have been used cannot be refunded. ${CREDIT_EXPIRY}`],
  },
  {
    title: "3. How to ask for a refund",
    blocks: [`Email ${SUPPORT_EMAIL} with your name, the email on your account and the purchase you are asking about.`],
  },
  {
    title: "4. If something went wrong",
    blocks: [`If the service was faulty, or was not as described, tell us at ${SUPPORT_EMAIL} and we will review it and, where fair, refund you. This policy doesn't affect your rights under Philippine law, including the Consumer Act of the Philippines (Republic Act No. 7394).`],
  },
  {
    title: "5. How refunds are paid",
    blocks: ["Refunds go back to the original payment method without undue delay, and within 14 days of the day we agree the refund."],
  },
  {
    title: "6. Complaints",
    blocks: [
      `If you are unhappy with how we handled your refund, contact ${SUPPORT_EMAIL}. You can also file a complaint with the Department of Trade and Industry (DTI).`,
      "Complaints about a lawyer's service go to that lawyer first. You can also bring them to the Integrated Bar of the Philippines.",
    ],
  },
  {
    title: "7. Who we are",
    blocks: [`ilovelawyer is operated by ${COMPANY.name}, a Delaware corporation (File No. ${COMPANY.fileNo}). Representative: ${COMPANY.representative}. Address: ${COMPANY.address}. Contact: ${SUPPORT_EMAIL}.`],
  },
];
