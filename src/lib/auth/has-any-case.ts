// Whether a sign-in belongs to a client who has made a case before (used by lib/auth/mutations.ts,
// and from there lib/auth/after-sign-in.ts). Its own module so the lists it asks for can be mocked.

import { listCases, pendingCases } from "@/lib/cases/api";

/** Whether the account has ever made a case: open, archived, or on its way out. One without goes on
 * to make its first rather than to an empty list, so a client who deleted every case they had must
 * count as returning, not new (#393). Null when it couldn't be checked (the sign-in isn't held up
 * for it), which lands as a returning client's. */
export async function hasAnyCase(): Promise<boolean | null> {
  try {
    if ((await listCases()).length) return true;
    if ((await listCases(true)).length) return true;
    // The cases waiting to be deleted are still cases the client made. This one call failing
    // doesn't make the answer unknown: the two lists above have already said there are none.
    return (await pendingCases().catch(() => [])).length > 0;
  } catch {
    return null;
  }
}
