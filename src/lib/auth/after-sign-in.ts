// Where a completed sign-in goes (used by lib/auth/mutations.ts). Pure, so it can be tested.

export const SIGNED_IN_PATH = "/cases";

/** The new-client flow's second step (app/(onboarding)/start/privacy), before the first story. It
 * goes straight on to the first case (FIRST_CASE_PATH) when the client has already agreed. */
export const ONBOARDING_PRIVACY_PATH = "/start/privacy";

/** Making the first case: New case, which on a story site shows a first case's story in focus
 * (components/shell/first-case.tsx); elsewhere the chat or the form. */
export const FIRST_CASE_PATH = "/cases/new";

/** Where "Start a case" goes from a public page: a new case, or sign-up first. */
export function startCasePath(signedIn: boolean) {
  return signedIn ? FIRST_CASE_PATH : "/signup";
}

/** Where /signup leads. A visitor who seems signed in already (lib/auth/session-hint.ts) goes on to a
 * new case, which sends them to sign in if the session turns out to be over. On a site with the
 * story-first way in, sign-up is step 1 of 2 of the new-client flow. */
export function signUpPath({ hasSession, storyIntake }: { hasSession: boolean; storyIntake: boolean }) {
  if (hasSession) return FIRST_CASE_PATH;
  return storyIntake ? "/login?tab=signup&flow=start" : "/login?tab=signup";
}

/**
 * A client with no case yet never lands on an empty list: an account made (or verified) just now,
 * or one that signs in before making its first case, goes on to make one. On a site with the
 * story-first way in that's the privacy step and then the story; elsewhere the new-case screen. Any
 * other sign-in lands on the cases, or on a new case when a problem was typed into the landing
 * page's search box first.
 *
 * `hasCases` is null when it couldn't be checked: the sign-in then lands as a returning client's.
 */
export function afterSignInPath({
  isNewAccount,
  hasCases,
  storyIntake,
  searchText,
}: {
  isNewAccount: boolean;
  hasCases: boolean | null;
  storyIntake: boolean;
  searchText: string | null;
}) {
  const firstCase = isNewAccount || hasCases === false;
  if (firstCase && storyIntake) return ONBOARDING_PRIVACY_PATH;
  if (firstCase || searchText) return FIRST_CASE_PATH;
  return SIGNED_IN_PATH;
}
