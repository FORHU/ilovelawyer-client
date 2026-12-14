import type { TenantCode } from "@/lib/tenant/client-tenant";
import type { Lang } from "@/lib/i18n/translate";
import type { ConsultationChecklistCopy } from "./content/types";
import { OPERATOR_NOTE } from "./copy";

/**
 * The landing page of a site whose lawyers and AI chat aren't open yet (PH; see lib/tenant/sites.ts).
 * The UK and Korean sites have the full landing (components/landing/story.tsx and the rest, with
 * lib/marketing/content), which promises a verified lawyer, so this one says only what works there
 * today. DRAFT: needs the same legal review as the UK copy (lib/marketing/copy.ts). One copy per
 * language the site offers (lib/i18n/language.ts).
 */
export interface SiteLandingCopy {
  lang: string;
  eyebrow: string;
  headline: [string, string];
  sub: string;
  checklist: ConsultationChecklistCopy;
  start: string;
  signIn: string;
  features: { title: string; body: string; soon?: boolean }[];
  soon: string;
  disclaimer: string;
  /** Who runs the site (FORHU Inc.), in the footer. */
  legalNote: string;
  legal: { label: string; terms: string; privacy: string; refunds: string };
  seo: { title: string; description: string };
}

const COPY: Partial<Record<TenantCode, Partial<Record<Lang, SiteLandingCopy>>>> = {
  PH: { en: {
    lang: "en-PH",
    eyebrow: "ilovelawyer Philippines",
    headline: ["Prepare for your first", "lawyer consultation."],
    sub: "Write down what's happening and keep your documents together, in one place. Lawyers in the Philippines are coming soon.",
    checklist: {
      link: "View the checklist",
      heading: "What to prepare before speaking with a lawyer",
      items: [
        { title: "List the dates and people involved", body: "For example, “June 3: sent the seller my payment. June 10: messaged the seller about the missing delivery.” Mark dates as approximate when you are unsure." },
        { title: "Collect records that show what happened", body: "For a missing delivery, gather the order confirmation, payment receipt and messages with the seller. Note which records you still need to find." },
        { title: "Write down your questions", body: "What can I do about the missing delivery? Which other records would help? What should I ask about fees before taking the next step?" },
      ],
    },
    start: "Start your case",
    signIn: "Sign in",
    features: [
      { title: "Your case, in order", body: "Keep the people involved, the dates and your own notes together, one case for each problem." },
      { title: "Your documents, kept safe", body: "Add contracts, letters and photos to your case, and find them again when you need them." },
      { title: "Philippine lawyers", body: "Lawyer requests will open on this site later.", soon: true },
      { title: "Tell your story", body: "Use English or Filipino to prepare your case brief. You can add details or correct them in chat." },
    ],
    soon: "Coming soon",
    disclaimer: "ilovelawyer is not a law firm and does not give legal advice.",
    legalNote: OPERATOR_NOTE,
    legal: { label: "Legal", terms: "Terms", privacy: "Privacy", refunds: "Refunds" },
    seo: {
      title: "What to prepare before consulting a lawyer | ilovelawyer Philippines",
      description: "Prepare for a lawyer consultation in the Philippines: a checklist of dates, documents and questions. Lawyer access is coming soon.",
    },
  } },
};

/** The landing copy for `site` in `lang`, or undefined for a site with the full landing (UK, KR). */
export function siteLandingCopy(site: TenantCode, lang: Lang): SiteLandingCopy | undefined {
  const byLang = COPY[site];
  return byLang?.[lang] ?? (byLang ? Object.values(byLang)[0] : undefined);
}
