// The landing header's account links and when it turns solid. Pure, so they can be tested.

import { SIGNED_IN_PATH, startCasePath } from "@/lib/auth/after-sign-in";

export interface LandingNavCopy {
  signIn: string;
  start: string;
  myCases: string;
}

export interface LandingAccountLink {
  href: string;
  label: string;
  /** The filled button (Start a case); the other is the outlined one. */
  primary: boolean;
}

/**
 * The two account links in the landing header and its phone menu. A signed-out visitor gets Log in
 * and Start (sign-up); a signed-in client gets My cases and Start, which opens a new case.
 */
export function landingAccountLinks(signedIn: boolean, nav: LandingNavCopy): [LandingAccountLink, LandingAccountLink] {
  return [
    signedIn ? { href: SIGNED_IN_PATH, label: nav.myCases, primary: false } : { href: "/login", label: nav.signIn, primary: false },
    { href: startCasePath(signedIn), label: nav.start, primary: true },
  ];
}

/**
 * The scroll position at which the fixed header turns solid: 70% of the window, or sooner if the
 * hero's bottom edge reaches the header's bottom edge first. On a phone the hero can be taller than
 * the window (it has a minimum height), so 70% of the window alone could leave the header see-through
 * over the next section; the hero's own edge never can.
 */
export function solidHeaderStart({
  viewportHeight,
  heroBottom,
  headerHeight,
}: {
  viewportHeight: number;
  /** The hero's bottom edge, measured from the top of the page. */
  heroBottom: number | null;
  headerHeight: number;
}): number {
  const byWindow = viewportHeight * 0.7;
  if (heroBottom === null || !Number.isFinite(heroBottom)) return byWindow;
  return Math.max(0, Math.min(byWindow, heroBottom - headerHeight));
}

/** Whether an event should close an open header menu: Escape, or a press outside the menu and the
 * button that opened it. */
export function closesMenu(
  event: { type: string; key?: string; target?: unknown },
  isInside: (target: unknown) => boolean,
): "escape" | "outside" | null {
  if (event.type === "keydown") return event.key === "Escape" ? "escape" : null;
  if (event.type === "pointerdown") return isInside(event.target) ? null : "outside";
  return null;
}
