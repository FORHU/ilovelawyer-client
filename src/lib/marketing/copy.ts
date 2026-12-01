// The landing page's legal and trust wording, in English for the UK site (the Korean site's is in
// lib/marketing/content/kr.ts). DRAFT: a UK solicitor must review all of it before
// launch (FORHU/ilovelawyer-app#798, #846). [Square brackets] are facts or decisions still to come;
// they show as dashed chips and must all be gone before the page goes public.
//
// Pricing follows the app and API, not the design's draft. Creating a case is free and credits are
// paid (lib/auth/terms.ts). Hiring a lawyer means paying their fee plus a platform fee through
// ilovelawyer, and what lawyers see follows the consent text (client-request.constants.ts in
// ilovelawyer-api). The draft described a fee to open a case and a referral fee paid by the solicitor.

export type CopyPart = { kind: "text" | "placeholder"; text: string } | { kind: "link"; text: string; href: string };

const LINKS: Record<string, string> = { "Privacy Policy": "/privacy", "Refunds Policy": "/refunds", "개인정보처리방침": "/privacy", "환불 정책": "/refunds" };

/** Splits wording into plain text, [placeholders] and links to the policies it names. */
export function copyParts(text: string): CopyPart[] {
  return text
    .split(/(\[[^\]]*\]|Privacy Policy|Refunds Policy|개인정보처리방침|환불 정책)/)
    .filter(Boolean)
    .map((t) => {
      if (t[0] === "[") return { kind: "placeholder", text: t };
      const href = LINKS[t];
      return href ? { kind: "link", text: t, href } : { kind: "text", text: t };
    });
}

export const DISCLAIMER = "AI guidance, not legal advice. Advice comes from the solicitor you choose.";

export const TRUST_CARDS = [
  {
    title: "Registered solicitors",
    body: "Every solicitor on ilovelawyer is regulated by the Solicitors Regulation Authority (SRA), the Law Society of Scotland or the Law Society of Northern Ireland. We check each solicitor's registration on their regulator's public register before they can respond. This isn't a recommendation of their services. You can look any solicitor up on their regulator's register yourself.",
  },
  {
    title: "What solicitors can see",
    body: "Before sharing, we show which solicitors receive which details and why. Solicitors first see an anonymised summary that leaves out names and documents. Up to three can take up your request, and each also sees the names of the people and organisations in your case, only to check for a conflict of interest. Only the solicitor you hire can read your case, its documents and your chat with the AI.",
  },
  {
    title: "How ilovelawyer is paid",
    body: "You can buy chat credits for your case. If you hire a solicitor, you pay the solicitor directly. ilovelawyer takes no part of their fee.",
  },
  {
    title: "Your data and AI",
    body: "We use AI to summarise what you tell us. Your information is used to provide the service and is not sold. We never sell it. You can ask to see, correct or delete it, subject to records we must keep by law. See our Privacy Policy for our AI providers.",
  },
];

export const FAQS = [
  {
    q: "What can the AI do?",
    a: "It helps you explain your situation in your own words, then turns it into a clear summary: the key dates, what usually happens next, and the questions a solicitor is likely to ask. It can also help you prepare for your first conversation.",
  },
  {
    q: "What can't the AI do?",
    a: "It can't give legal advice, tell you whether you will win, represent you, or replace a solicitor. It can make mistakes, so please check anything important with the solicitor you choose.",
  },
  {
    q: "Is this legal advice?",
    a: "No. ilovelawyer is not a law firm and the AI does not give legal advice. Legal advice comes from the independent solicitor you choose to instruct, and they are responsible to you for it.",
  },
  {
    q: "Do you check that solicitors are registered?",
    a: "Yes. Before a solicitor can receive requests or send quotes, one of our team checks them against their regulator's register: the Solicitors Regulation Authority (SRA), the Law Society of Scotland or the Law Society of Northern Ireland. We confirm that the name matches, that they are currently practising, and which parts of the UK they are qualified in. If a solicitor changes those details, they can't take new requests until we have checked again. A registration check is not a recommendation or endorsement of a solicitor's services.",
  },
  {
    q: "Do solicitors see my name?",
    a: "They first see an anonymised summary that leaves out names and documents. Solicitors who take up your request also see the names of the people and organisations in your case, only to check for a conflict of interest. The solicitor you hire can read your case, its documents and your chat with the AI, and may keep a copy afterwards, as solicitors are required to keep their files.",
  },
  {
    q: "How much does it cost?",
    a: "Creating a case is free, and each new case includes chat credits. You can buy more at the price shown before you pay. Requesting a solicitor is free. If you hire one, you pay the solicitor directly.",
  },
  {
    q: "How does ilovelawyer make money?",
    a: "You can buy additional chat credits for your case. You agree legal fees with your solicitor and pay them directly. See How ilovelawyer is paid above.",
  },
  {
    q: "Can I get a refund?",
    a: "Our Refunds Policy explains refunds for AI credit purchases, including your right to cancel within 14 days. For a refund of legal fees, contact the solicitor you paid.",
  },
  {
    q: "What if I don't like any of the quotes?",
    a: "You don't have to choose one, and you pay nothing for the quotes. Only a solicitor you hire can read your full case.",
  },
  {
    q: "What types of case do you handle?",
    a: "Employment, property and housing, family, and consumer matters, and other everyday legal problems. We do not handle personal injury cases.",
  },
  {
    q: "Is my information safe?",
    a: "Your connection to ilovelawyer is encrypted. We handle your data in line with UK data protection law. See our Privacy Policy.",
  },
];

/** Confirmed public corporate details shared across sites. */
export const COMPANY = {
  name: "FORHU Inc.",
  fileNo: "10371682",
  representative: "Jungkwan Shin",
  address: "30 Wall Street, 8th Floor, New York, NY 10005, USA",
} as const;

/** The customer contact for every site. */
export const SUPPORT_EMAIL = "ilovelawyer@forhu.ai";

/** The English footer line saying who runs the site, for the UK and Philippine pages. */
export const OPERATOR_NOTE = `ilovelawyer is operated by ${COMPANY.name}, a Delaware corporation (File No. ${COMPANY.fileNo}). Representative: ${COMPANY.representative}. ${COMPANY.address}. Contact: ${SUPPORT_EMAIL}.`;

/** A block is a paragraph, or a list of items. */
export interface LegalSection {
  title: string;
  blocks: (string | string[])[];
}

export const PRIVACY_SECTIONS: LegalSection[] = [
  {
    title: "Who we are",
    blocks: [`${COMPANY.name}, a Delaware corporation (File No. ${COMPANY.fileNo}), ${COMPANY.address}. Representative: ${COMPANY.representative}. We are the data controller. Contact: ${SUPPORT_EMAIL}. [UK GDPR representative address: CONFIRM.] [ICO registration number: REQUIRED if applicable.]`],
  },
  {
    title: "What we collect",
    blocks: ["Account details (name, email, phone); the information you give us about your situation, including anything you upload, which may include sensitive information; payment details (handled by our payment provider, Stripe: we do not store your card number); technical data (device, IP address, cookies); and messages with your solicitor."],
  },
  {
    title: "Why we use it, and our legal basis",
    blocks: [
      [
        "To provide the service you asked for (contract).",
        "To anonymise your summary and send it to solicitors, and to show those who take up your request the names in your case for a conflict check (contract).",
        "To share your case with the solicitor you hire (contract and your instruction).",
        "To prevent fraud and keep the service secure (legitimate interests).",
        "To meet legal obligations (legal obligation).",
        "Marketing, only if you opt in (consent).",
        "[Special category data: if your case involves health, ethnicity, sexuality, etc., we rely on your explicit consent. CONFIRM LEGAL BASIS WITH SOLICITOR.]",
      ],
    ],
  },
  {
    title: "AI processing",
    blocks: ["We use AI to help summarise and organise what you tell us. [Name of AI providers and where processing happens: CONFIRM.] Your content is [not used to train AI models: CONFIRM WITH PROVIDER TERMS]. AI output can be wrong, and a person decides what to do with it. No decision with legal effect is made about you by AI alone."],
  },
  {
    title: "Who we share it with",
    blocks: ["The solicitor you hire (your case, its documents and your chat with the AI; they may keep a copy afterwards, as solicitors are required to keep their files), solicitors who take up your request (an anonymised summary, plus the names in your case for a conflict check), our payment provider, hosting and AI providers acting on our instructions, and authorities where the law requires. We do not sell your data."],
  },
  {
    title: "Where it is stored",
    blocks: ["[UK / EEA: CONFIRM.] If we transfer data outside the UK, we use safeguards such as the UK International Data Transfer Agreement or an adequacy decision."],
  },
  {
    title: "How long we keep it",
    blocks: ["[Case data: X years after the case closes. Account data: until you delete your account, then Y months. Payment records: 6 years for tax purposes. CONFIRM.]"],
  },
  {
    title: "Your rights",
    blocks: [`You can ask to access, correct, delete, restrict or move your data, and object to how we use it. You can withdraw consent at any time. Email ${SUPPORT_EMAIL}. We aim to respond within one month.`],
  },
  {
    title: "Complaints",
    blocks: ["If you are unhappy, contact us first. You can also complain to the Information Commissioner's Office: ico.org.uk, 0303 123 1113."],
  },
  { title: "Cookies", blocks: ["We use [essential cookies only / analytics with consent]. [Cookie banner and table needed: DECISION.]", "Pages showing the Google sign-in or Gmail connect button load Google’s sign-in script to provide that feature. Pages without either button do not load that script."] },
  { title: "Changes", blocks: ["We'll tell you about material changes by email or notice in the app."] },
];

export const REFUNDS_SECTIONS: LegalSection[] = [
  {
    title: "1. Who this covers",
    blocks: ["Creating a case and requesting a solicitor are free. This policy covers AI credit purchases. You pay your solicitor directly for their services."],
  },
  {
    title: "2. Your right to cancel (14 days)",
    blocks: [`If you are a consumer, you can cancel your purchase within 14 days of buying it, without giving a reason. To cancel, email ${SUPPORT_EMAIL} with your name and the email on your account.`],
  },
  {
    title: "3. If you have already started using the service",
    blocks: ["You can ask us to start the service straight away. If you then cancel within the 14 days, we may keep a fair amount for what you have already used, and we will refund the rest. [DECISION: define the amount. Typical option: refund the top-up minus the value of AI credits already used.]"],
  },
  {
    title: "4. AI credit top-ups",
    blocks: ["Unused credits can be refunded within 14 days of purchase. Credits that have been used cannot be refunded. [DECISION: whether credits expire and when.]"],
  },
  {
    title: "5. Paying a solicitor's quote",
    blocks: ["You pay your solicitor directly. Contact your solicitor about a refund of legal fees. If you need help with an earlier payment collected by ilovelawyer, contact our support team."],
  },
  {
    title: "6. If something went wrong",
    blocks: [`If the service was faulty, or was not as described, tell us at ${SUPPORT_EMAIL} within [30] days and we will review it and, where fair, refund you.`],
  },
  { title: "7. How refunds are paid", blocks: ["Refunds go back to the original payment method within [14] days of us agreeing the refund."] },
  {
    title: "8. Complaints",
    blocks: [`If you are unhappy with how we handled your refund, contact ${SUPPORT_EMAIL}. You can also use [ADR scheme, if any]. Complaints about a solicitor's service go to the solicitor first, and then to the Legal Ombudsman.`],
  },
];

/** The Terms' sections in the legal page's shape, so /terms and the sign-up dialog can't drift apart. */
export function termsToLegalSections(sections: { title: string; paragraphs: string[]; bullets?: string[]; prohibited?: string[]; quote?: string }[]): LegalSection[] {
  return sections.map((s) => ({
    title: s.title,
    blocks: [...s.paragraphs, ...(s.bullets ? [s.bullets] : []), ...(s.prohibited ? [s.prohibited] : []), ...(s.quote ? [s.quote] : [])],
  }));
}

export const legalSectionId = (title: string, i: number) =>
  `s${i + 1}-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40)}`;
