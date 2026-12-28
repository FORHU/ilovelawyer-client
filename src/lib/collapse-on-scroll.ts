/**
 * When the phone's case header folds down to a one-line title (#409): once the client has scrolled a
 * tab's content a little way down, and back open only at the top. The two thresholds are far apart
 * so the header doesn't flicker on the boundary, and a tab only folds it when its content is long
 * enough to stay scrollable once the header's room is handed over (otherwise folding would shrink
 * the scroll range, snap the content back to the top and open the header again, round and round).
 */

/** Scrolled at least this far down, the header folds. */
export const COLLAPSE_AT = 48;
/** Back within this distance of the top, it opens again. */
export const EXPAND_AT = 8;
/** How much further than the visible area the content must reach before folding is worth it. More
 * than the room the folded parts take (the top line, "Get a lawyer" and the evidence banner, about
 * 200 px together), plus COLLAPSE_AT. */
export const MIN_SCROLL_RANGE = 320;

export interface ScrollMetrics {
  scrollTop: number;
  scrollHeight: number;
  clientHeight: number;
}

export function nextCollapsed(collapsed: boolean, { scrollTop, scrollHeight, clientHeight }: ScrollMetrics): boolean {
  if (scrollTop <= EXPAND_AT) return false;
  if (collapsed) return true;
  return scrollTop >= COLLAPSE_AT && scrollHeight - clientHeight >= MIN_SCROLL_RANGE;
}

/** Only an element that scrolls up and down counts: a sideways row of chips reports scrollTop 0 and
 * would otherwise open the header every time it's swiped, and a text box's own scrolling isn't the
 * page's. */
export function isVerticalScroller(el: { tagName: string; scrollHeight: number; clientHeight: number }): boolean {
  return el.tagName !== "TEXTAREA" && el.scrollHeight > el.clientHeight;
}
