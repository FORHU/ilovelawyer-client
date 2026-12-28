// The "a session may exist" flag: a bare "1" cookie the API sets beside the httpOnly refresh cookie
// (its utils/refreshTokenCookie.ts). It holds no secret, so the browser and the server rendering a
// page can both read it. It only ever decides what to show first; the session itself is checked.

import type { SessionStatus } from "./session";

const NAME = "hasSession";

/** Whether a Cookie header, or document.cookie, carries the flag. */
export function hasSessionCookie(cookies: string | null | undefined): boolean {
  return !!cookies?.split(";").some((c) => c.trim() === `${NAME}=1`);
}

/** Whether to show a visitor the signed-in links: the flag's word until the session is checked. */
export function seemsSignedIn(status: SessionStatus, hint: boolean): boolean {
  return status === "unknown" ? hint : status === "signedIn";
}

/** Drops the flag once the API has refused the session behind it: a refused refresh leaves it in
 * place, and pages would keep opening as if someone were signed in. */
export function clearSessionHint() {
  if (typeof document !== "undefined") document.cookie = `${NAME}=; Path=/; Max-Age=0; SameSite=Lax`;
}
