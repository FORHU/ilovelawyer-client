import { describe, expect, it } from "vitest";
import { COLLAPSE_AT, EXPAND_AT, MIN_SCROLL_RANGE, isVerticalScroller, nextCollapsed } from "../collapse-on-scroll";

// A long Overview on a 900 px phone: plenty to scroll through.
const long = (scrollTop: number) => ({ scrollTop, scrollHeight: 3000, clientHeight: 650 });

describe("Folding the phone's case header on scroll (#409)", () => {
  it("stays open at the top and folds once the content is scrolled a little way down", () => {
    expect(nextCollapsed(false, long(0))).toBe(false);
    expect(nextCollapsed(false, long(COLLAPSE_AT - 1))).toBe(false);
    expect(nextCollapsed(false, long(COLLAPSE_AT))).toBe(true);
  });

  it("stays folded on the way back up until the content is at the top again", () => {
    expect(nextCollapsed(true, long(COLLAPSE_AT - 1))).toBe(true);
    expect(nextCollapsed(true, long(EXPAND_AT + 1))).toBe(true);
    expect(nextCollapsed(true, long(EXPAND_AT))).toBe(false);
    expect(nextCollapsed(true, long(0))).toBe(false);
  });

  it("leaves the header open on content too short to stay scrollable once it folds", () => {
    const short = { scrollTop: 100, scrollHeight: 650 + MIN_SCROLL_RANGE - 1, clientHeight: 650 };
    expect(nextCollapsed(false, short)).toBe(false);
    expect(nextCollapsed(false, { ...short, scrollHeight: 650 + MIN_SCROLL_RANGE })).toBe(true);
  });

  it("only listens to elements that scroll up and down", () => {
    expect(isVerticalScroller({ tagName: "DIV", scrollHeight: 3000, clientHeight: 650 })).toBe(true);
    // A sideways row of chips is no taller than it shows.
    expect(isVerticalScroller({ tagName: "DIV", scrollHeight: 44, clientHeight: 44 })).toBe(false);
    expect(isVerticalScroller({ tagName: "TEXTAREA", scrollHeight: 400, clientHeight: 120 })).toBe(false);
  });
});
