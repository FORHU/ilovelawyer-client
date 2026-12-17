import { describe, expect, it } from "vitest";
import { chatBoxIn, chatDropTracker, screenPoint, type DropElement } from "../chat-drop";

/** A stand-in element: inside the chat box when given one. */
function el(box?: FakeBox): DropElement {
  return { closest: () => box ?? null, setAttribute() {}, removeAttribute() {} };
}
type FakeBox = DropElement & { lit: boolean };
function chatBox(): FakeBox {
  const box: FakeBox = {
    lit: false,
    closest: () => box,
    setAttribute: () => (box.lit = true),
    removeAttribute: () => (box.lit = false),
  };
  return box;
}

describe("chatBoxIn", () => {
  it("finds the chat box under a dragged card", () => {
    const box = chatBox();
    expect(chatBoxIn([el(), el(box)])).toBe(box);
  });
  it("is null away from the chat box", () => {
    expect(chatBoxIn([el(), el()])).toBeNull();
    expect(chatBoxIn([])).toBeNull();
  });
});

describe("chatDropTracker", () => {
  const box = chatBox();
  const at = (x: number) => (x > 100 ? [el(box)] : [el()]);

  it("lights the chat box only while the pointer is over it", () => {
    const tracker = chatDropTracker((x) => at(x));
    tracker.move(50, 0);
    expect(box.lit).toBe(false);
    tracker.move(150, 0);
    expect(box.lit).toBe(true);
    tracker.move(20, 0);
    expect(box.lit).toBe(false);
  });

  it("says a drop over the chat box hit it, and clears the light", () => {
    const tracker = chatDropTracker((x) => at(x));
    tracker.move(150, 0);
    expect(tracker.end(150, 0)).toBe(true);
    expect(box.lit).toBe(false);
  });

  it("says a drop elsewhere missed", () => {
    const tracker = chatDropTracker((x) => at(x));
    tracker.move(150, 0);
    expect(tracker.end(10, 0)).toBe(false);
    expect(box.lit).toBe(false);
  });

  it("goes by the last point seen when the release has none", () => {
    const tracker = chatDropTracker((x) => at(x));
    tracker.move(150, 0);
    expect(tracker.end()).toBe(true);
    expect(chatDropTracker((x) => at(x)).end()).toBe(false);
  });
});

describe("screenPoint", () => {
  it("reads a mouse or pointer event", () => {
    expect(screenPoint({ clientX: 3, clientY: 4 })).toEqual({ x: 3, y: 4 });
  });
  it("reads a touch that ended", () => {
    expect(screenPoint({ changedTouches: [{ clientX: 5, clientY: 6 }] })).toEqual({ x: 5, y: 6 });
  });
  it("is null without a point", () => {
    expect(screenPoint(null)).toBeNull();
    expect(screenPoint({ changedTouches: [] })).toBeNull();
  });
});
