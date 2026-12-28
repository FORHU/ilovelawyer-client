/** How long a finger has to stay down before a press counts as a long press (#425). */
export const LONG_PRESS_MS = 500;
/** How far the finger may drift, in px either way, before the press is a scroll and not a long press. */
export const LONG_PRESS_SLOP = 10;

/** What the long press reads of a pointer event: React's and the DOM's PointerEvent have all of it. */
export interface PressPointer {
  pointerId: number;
  pointerType: string;
  clientX: number;
  clientY: number;
}

export interface LongPressTimers {
  set(fn: () => void, ms: number): unknown;
  clear(id: unknown): void;
}

const browserTimers: LongPressTimers = {
  set: (fn, ms) => setTimeout(fn, ms),
  clear: (id) => clearTimeout(id as ReturnType<typeof setTimeout>),
};

/** Only a finger or a pen long presses: a mouse has hover and a right click, and keeps the ⋯. */
export function isPressPointer(pointerType: string): boolean {
  return pointerType === "touch" || pointerType === "pen";
}

export interface LongPress {
  /** Starts timing a press. Returns false when this pointer doesn't long press (a mouse). */
  down(e: PressPointer): boolean;
  /** Cancels the press once the finger has moved further than the slop, which is a scroll. */
  move(e: PressPointer): void;
  /** The finger lifted. Before the delay that's a tap, and the press just ends. */
  up(e: PressPointer): void;
  /** The browser took the touch over (pointercancel), or the element went away. */
  cancel(): void;
  /** Whether the last press got as far as a long press, so its lift isn't also a tap. */
  readonly fired: boolean;
}

/**
 * The long press as a small state machine, apart from React so it can be tested with fake timers.
 * One finger at a time: a second finger (a pinch) cancels. `onPressChange` says when a press is
 * being held, for the pressed look, and when it ends, by firing, lifting, moving or cancelling.
 */
export function createLongPress({
  onLongPress,
  onPressChange,
  delay = LONG_PRESS_MS,
  slop = LONG_PRESS_SLOP,
  timers = browserTimers,
}: {
  onLongPress: () => void;
  onPressChange?: (pressing: boolean) => void;
  delay?: number;
  slop?: number;
  timers?: LongPressTimers;
}): LongPress {
  let press: { id: number; x: number; y: number; timer: unknown } | null = null;
  let fired = false;

  const end = () => {
    if (!press) return;
    timers.clear(press.timer);
    press = null;
    onPressChange?.(false);
  };

  return {
    down(e) {
      if (press) {
        // A second finger while one is held: a pinch or a two-finger scroll, never a long press.
        end();
        return false;
      }
      if (!isPressPointer(e.pointerType)) return false;
      fired = false;
      const id = e.pointerId;
      press = {
        id,
        x: e.clientX,
        y: e.clientY,
        timer: timers.set(() => {
          if (press?.id !== id) return;
          end();
          fired = true;
          onLongPress();
        }, delay),
      };
      onPressChange?.(true);
      return true;
    },
    move(e) {
      if (!press || e.pointerId !== press.id) return;
      if (Math.abs(e.clientX - press.x) > slop || Math.abs(e.clientY - press.y) > slop) end();
    },
    up(e) {
      if (press && e.pointerId === press.id) end();
    },
    cancel() {
      end();
    },
    get fired() {
      return fired;
    },
  };
}
