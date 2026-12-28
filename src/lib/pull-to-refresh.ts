/** How far the pull indicator travels at most, and how far a pull has to go to count as a refresh. */
export const PULL_MAX = 96;
export const PULL_THRESHOLD = 64;

const RESISTANCE = 0.5;

/** The indicator's travel for a finger that has moved `dy` px down: it follows the finger at half
 * speed and stops at PULL_MAX. Upward or zero movement is no pull. */
export function pullDistance(dy: number): number {
  if (!(dy > 0)) return 0;
  return Math.min(PULL_MAX, dy * RESISTANCE);
}

/** A pull only starts from the very top of the scroller, so a normal scroll back up never refreshes. */
export function canStartPull(scrollTop: number): boolean {
  return scrollTop <= 0;
}

export function reachedThreshold(distance: number): boolean {
  return distance >= PULL_THRESHOLD;
}

/** What canStartPullFrom reads of an element: the DOM's own Element has all of it. */
export interface PullNode {
  parentElement: PullNode | null;
  scrollTop: number;
  scrollHeight: number;
  clientHeight: number;
  closest(selector: string): unknown;
}

/** Where a touch never starts a pull: typing (a text field scrolls and selects with the finger), a
 * canvas that reads drags itself (the mind map), a dialog or sheet over the screen (they're portals,
 * so outside the shell anyway), or anything marked data-no-pull. */
const NO_PULL = "input, textarea, select, [contenteditable=''], [contenteditable='true'], canvas, dialog, [role='dialog'], [data-no-pull]";

/**
 * Whether a touch on `target` may start a pull-to-refresh in the mobile shell's content area `root`.
 * Each screen scrolls inside its own scroller(s), so every vertical scroller between the finger and
 * the root has to be at its top: pulling down anywhere else only scrolls up. A screen with nothing
 * to scroll can always be pulled. A chat that sticks to the bottom is pulled only once scrolled to
 * its top.
 */
export function canStartPullFrom(
  target: PullNode | null,
  root: PullNode,
  overflowYOf: (el: PullNode) => string = (el) => getComputedStyle(el as unknown as Element).overflowY,
): boolean {
  if (!target || target.closest(NO_PULL)) return false;
  for (let el: PullNode | null = target; el; el = el.parentElement) {
    const scrolls = /^(auto|scroll)$/.test(overflowYOf(el)) && el.scrollHeight > el.clientHeight;
    if (scrolls && !canStartPull(el.scrollTop)) return false;
    if (el === root) return true;
  }
  // Not inside the root at all (a portal, a sheet): not the screen's to refresh.
  return false;
}
