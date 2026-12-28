import { describe, it, expect } from "vitest";
import { PULL_MAX, PULL_THRESHOLD, canStartPull, canStartPullFrom, pullDistance, reachedThreshold, type PullNode } from "../pull-to-refresh";

describe("pullDistance", () => {
  it("is no pull for upward or zero movement", () => {
    expect(pullDistance(0)).toBe(0);
    expect(pullDistance(-40)).toBe(0);
    expect(pullDistance(NaN)).toBe(0);
  });

  it("follows the finger with resistance and stops at the maximum", () => {
    expect(pullDistance(40)).toBe(20);
    expect(pullDistance(10_000)).toBe(PULL_MAX);
  });
});

describe("canStartPull", () => {
  it("only starts from the top of the scroller", () => {
    expect(canStartPull(0)).toBe(true);
    expect(canStartPull(1)).toBe(false);
    expect(canStartPull(240)).toBe(false);
  });
});

describe("reachedThreshold", () => {
  it("refreshes only once the pull is long enough", () => {
    expect(reachedThreshold(PULL_THRESHOLD - 1)).toBe(false);
    expect(reachedThreshold(PULL_THRESHOLD)).toBe(true);
  });
});

describe("canStartPullFrom (the mobile shell's pull, on any screen)", () => {
  // A stand-in for the DOM: a chain of elements, each with its own scroll position and overflow.
  type Node = PullNode & { overflowY: string; blocked?: boolean };
  const node = (parent: Node | null, props: Partial<Node> = {}): Node => ({
    parentElement: parent,
    scrollTop: 0,
    scrollHeight: 100,
    clientHeight: 100,
    overflowY: "visible",
    closest() {
      for (let el: Node | null = this as Node; el; el = el.parentElement as Node | null) if (el.blocked) return el;
      return null;
    },
    ...props,
  });
  const overflowYOf = (el: PullNode) => (el as Node).overflowY;
  const screen = (scrollTop: number, scrollHeight = 2000) => {
    const root = node(null);
    const scroller = node(root, { overflowY: "auto", scrollTop, scrollHeight, clientHeight: 600 });
    const card = node(scroller);
    return { root, scroller, card };
  };

  it("starts from a screen scrolled to its top, and from one with nothing to scroll", () => {
    const { root, card } = screen(0);
    expect(canStartPullFrom(card, root, overflowYOf)).toBe(true);
    const short = screen(0, 400);
    expect(canStartPullFrom(short.card, short.root, overflowYOf)).toBe(true);
  });

  it("only scrolls up when the screen isn't at its top, like a chat sitting at its newest message", () => {
    const { root, card } = screen(320);
    expect(canStartPullFrom(card, root, overflowYOf)).toBe(false);
  });

  it("needs every scroller under the finger at its top, nested ones included", () => {
    const { root, card } = screen(0);
    const list = node(card, { overflowY: "auto", scrollTop: 80, scrollHeight: 900, clientHeight: 300 });
    expect(canStartPullFrom(node(list), root, overflowYOf)).toBe(false);
    // A scroller that can't scroll (content fits) doesn't count, whatever it says.
    const fits = node(card, { overflowY: "auto", scrollTop: 5, scrollHeight: 200, clientHeight: 300 });
    expect(canStartPullFrom(node(fits), root, overflowYOf)).toBe(true);
  });

  it("never starts from a text field, a canvas, a dialog or anything marked data-no-pull", () => {
    const { root, card } = screen(0);
    expect(canStartPullFrom(node(card, { blocked: true }), root, overflowYOf)).toBe(false);
  });

  it("isn't the screen's to refresh outside the shell's content (a portal)", () => {
    const { root } = screen(0);
    expect(canStartPullFrom(node(null), root, overflowYOf)).toBe(false);
    expect(canStartPullFrom(null, root, overflowYOf)).toBe(false);
  });
});
