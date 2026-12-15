import { lawyerAppUrl, type TenantCode } from "./client-tenant";
import { msg } from "@/lib/i18n/msg";

/**
 * What one site of the client app offers and how it speaks. The client counterpart of
 * ilovelawyer-app's config/tenant-codes/*.ts. The API enforces the same limits (its
 * CLIENT_REQUESTS_OPEN_TENANTS and INTAKE_CHAT_OPEN_TENANTS), so hiding something here is never the
 * only guard.
 */
export interface SiteConfig {
  code: TenantCode;
  /** The country, as a sentence uses it: "the UK", "the Philippines", "Korea". */
  country: string;
  /** A town or city on this site, for the example in a "Town or city" box. */
  placeExample: string;
  /** Formats dates and numbers. */
  locale: string;
  /** Finding a lawyer, quotes and hiring. "coming-soon" until lawyers on the site can take requests. */
  clientRequests: "open" | "coming-soon";
  /** The AI intake chat. "coming-soon" until the site has its own intake persona: the UK one must
   * never answer a client of another country. */
  intakeChat: "open" | "coming-soon";
  /** Readiness, document analysis suggestions and Gmail suggestions. */
  additionalAi: boolean;
  /** The story-first way into a new case: the client tells what happened, by voice or typing, and
   * sees what we understood before any question. Needs the site's AI, so never "open" where
   * `intakeChat` isn't. "off" keeps the chat's own start screen. */
  storyIntake: "open" | "off";
  /** The client's AI chat takes no credits and there's nothing to buy, so no screen mentions
   * credits. The API's clientAiUnlimited says the same (ilovelawyer-api#291). */
  aiUnlimited: boolean;
  /** Ask which part of the UK a case is in (England and Wales, Scotland, Northern Ireland). */
  regionQuestion: boolean;
  /** The client pays the hired lawyer directly, and ilovelawyer takes no fee (ilovelawyer-api#695,
   * #694). The API's `paysLawyerDirectly` on a request says the same; this is for screens with no
   * request, like Find a lawyer. */
  paysLawyerDirectly: boolean;
  /** A new account must tick "I am 18 or older" on the sign-up form (every site), and the API records
   * it (ageConfirmedAt). On KR the API also refuses a sign-up without it (its requiresAgeConfirmation,
   * AGE_CONFIRMATION_REQUIRED; ilovelawyer-api#771) and asks a Google sign-up for it (the Google
   * step); on UK and PH it doesn't require it, so only this form asks. */
  asksAgeConfirmation: boolean;
  /** A case is archived before it can be deleted, deleting an archived case is permanent at once, and a
   * case with an open lawyer request (still up, or accepted) can't be archived. The API refuses the
   * same (CASE_NOT_ARCHIVED, CASE_HAS_OPEN_REQUEST; FORHU/ilovelawyer-app#1087). */
  archiveBeforeDelete: boolean;
  /** Settings offers "Close account" and the support chat runs the delete-account flow. Elsewhere the
   * client is pointed to support. */
  selfServiceAccountClosure: boolean;
  /** The lawyer app on this site, for a lawyer account that signed in here. */
  lawyerAppUrl: string;
}

export const SITES: Record<TenantCode, SiteConfig> = {
  UK: {
    code: "UK",
    country: msg("the UK"),
    placeExample: msg("Leeds"),
    locale: "en-GB",
    clientRequests: "open",
    intakeChat: "open",
    additionalAi: true,
    storyIntake: "open",
    aiUnlimited: false,
    regionQuestion: true,
    paysLawyerDirectly: true,
    // Every site's service is for people 18 and over.
    asksAgeConfirmation: true,
    archiveBeforeDelete: false,
    selfServiceAccountClosure: false,
    lawyerAppUrl: lawyerAppUrl("UK"),
  },
  PH: {
    code: "PH",
    country: msg("the Philippines"),
    placeExample: msg("Quezon City"),
    locale: "en-PH",
    clientRequests: "coming-soon",
    intakeChat: "open",
    additionalAi: false,
    storyIntake: "open",
    aiUnlimited: false,
    regionQuestion: false,
    paysLawyerDirectly: true,
    asksAgeConfirmation: true,
    archiveBeforeDelete: false,
    selfServiceAccountClosure: true,
    lawyerAppUrl: lawyerAppUrl("PH"),
  },
  KR: {
    code: "KR",
    country: msg("Korea"),
    placeExample: msg("Gangnam-gu, Seoul"),
    locale: "ko-KR",
    // KR clients ask KR lawyers, quoted and paid in won.
    clientRequests: "open",
    // Chat Wonder's Korean intake persona (intake_kr).
    intakeChat: "open",
    additionalAi: true,
    storyIntake: "open",
    // KR clients don't pay for anything: their chat takes no credits.
    aiUnlimited: true,
    regionQuestion: false,
    // KR clients pay the lawyer directly: no payment or fee through ilovelawyer.
    paysLawyerDirectly: true,
    asksAgeConfirmation: true,
    archiveBeforeDelete: true,
    selfServiceAccountClosure: true,
    lawyerAppUrl: lawyerAppUrl("KR"),
  },
};
