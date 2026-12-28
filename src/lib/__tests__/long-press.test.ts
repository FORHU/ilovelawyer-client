import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LONG_PRESS_MS, LONG_PRESS_SLOP, createLongPress, isPressPointer, type PressPointer } from "../long-press";

const touch = (over: Partial<PressPointer> = {}): PressPointer => ({ pointerId: 1, pointerType: "touch", clientX: 100, clientY: 200, ...over });

function setup() {
  const onLongPress = vi.fn();
  const pressing: boolean[] = [];
  const press = createLongPress({ onLongPress, onPressChange: (p) => pressing.push(p) });
  return { press, onLongPress, pressing };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("isPressPointer", () => {
  it("long presses with a finger or a pen, never a mouse", () => {
    expect(isPressPointer("touch")).toBe(true);
    expect(isPressPointer("pen")).toBe(true);
    expect(isPressPointer("mouse")).toBe(false);
    expect(isPressPointer("")).toBe(false);
  });
});

describe("createLongPress (#425: long press a phone's chat message for Delete)", () => {
  it("fires once the finger has been down for the delay, and not before", () => {
    const { press, onLongPress, pressing } = setup();
    expect(press.down(touch())).toBe(true);
    expect(pressing).toEqual([true]);
    vi.advanceTimersByTime(LONG_PRESS_MS - 1);
    expect(onLongPress).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onLongPress).toHaveBeenCalledTimes(1);
    expect(press.fired).toBe(true);
    // The pressed look ends as the menu opens, not when the finger lifts.
    expect(pressing).toEqual([true, false]);
    press.up(touch());
    vi.advanceTimersByTime(LONG_PRESS_MS * 2);
    expect(onLongPress).toHaveBeenCalledTimes(1);
  });

  it("is a tap, not a long press, when the finger lifts early", () => {
    const { press, onLongPress, pressing } = setup();
    press.down(touch());
    vi.advanceTimersByTime(LONG_PRESS_MS - 100);
    press.up(touch());
    vi.advanceTimersByTime(LONG_PRESS_MS);
    expect(onLongPress).not.toHaveBeenCalled();
    expect(press.fired).toBe(false);
    expect(pressing).toEqual([true, false]);
  });

  it("is a scroll once the finger moves further than the slop, either way", () => {
    for (const moved of [touch({ clientY: 200 + LONG_PRESS_SLOP + 1 }), touch({ clientX: 100 - LONG_PRESS_SLOP - 1 })]) {
      const { press, onLongPress } = setup();
      press.down(touch());
      press.move(moved);
      vi.advanceTimersByTime(LONG_PRESS_MS);
      expect(onLongPress).not.toHaveBeenCalled();
    }
  });

  it("keeps going while the finger wobbles within the slop", () => {
    const { press, onLongPress } = setup();
    press.down(touch());
    press.move(touch({ clientX: 100 + LONG_PRESS_SLOP, clientY: 200 - LONG_PRESS_SLOP }));
    press.move(touch({ clientX: 95, clientY: 204 }));
    vi.advanceTimersByTime(LONG_PRESS_MS);
    expect(onLongPress).toHaveBeenCalledTimes(1);
  });

  it("ignores a mouse, which keeps the ⋯ and its right click", () => {
    const { press, onLongPress, pressing } = setup();
    expect(press.down(touch({ pointerType: "mouse" }))).toBe(false);
    vi.advanceTimersByTime(LONG_PRESS_MS * 2);
    expect(onLongPress).not.toHaveBeenCalled();
    expect(pressing).toEqual([]);
  });

  it("works with a pen too", () => {
    const { press, onLongPress } = setup();
    press.down(touch({ pointerType: "pen" }));
    vi.advanceTimersByTime(LONG_PRESS_MS);
    expect(onLongPress).toHaveBeenCalledTimes(1);
  });

  it("stops when the browser takes the touch over (pointercancel)", () => {
    const { press, onLongPress, pressing } = setup();
    press.down(touch());
    press.cancel();
    vi.advanceTimersByTime(LONG_PRESS_MS);
    expect(onLongPress).not.toHaveBeenCalled();
    expect(pressing).toEqual([true, false]);
  });

  it("stops on a second finger (a pinch), and that finger doesn't start one of its own", () => {
    const { press, onLongPress } = setup();
    press.down(touch());
    expect(press.down(touch({ pointerId: 2 }))).toBe(false);
    vi.advanceTimersByTime(LONG_PRESS_MS);
    expect(onLongPress).not.toHaveBeenCalled();
  });

  it("only listens to the finger that started the press", () => {
    const { press, onLongPress } = setup();
    press.down(touch());
    press.move(touch({ pointerId: 2, clientY: 900 }));
    press.up(touch({ pointerId: 2 }));
    vi.advanceTimersByTime(LONG_PRESS_MS);
    expect(onLongPress).toHaveBeenCalledTimes(1);
  });

  it("starts fresh on the next press", () => {
    const { press, onLongPress } = setup();
    press.down(touch());
    vi.advanceTimersByTime(LONG_PRESS_MS);
    press.up(touch());
    expect(press.fired).toBe(true);
    press.down(touch());
    expect(press.fired).toBe(false);
    press.up(touch());
    expect(onLongPress).toHaveBeenCalledTimes(1);
  });
});
