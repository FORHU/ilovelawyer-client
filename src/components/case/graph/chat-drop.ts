/** The chat box marks itself with this attribute: a dot or card let go over it asks about that item. */
export const CHAT_DROP_ATTR = "data-chat-drop";
/** Set on the chat box while something dragged from the map is over it, for its highlight. */
export const DROP_OVER_ATTR = "data-drop-over";

/** The little of an element the tracker touches, so it can be tested without a browser. */
export interface DropElement {
  closest(selector: string): DropElement | null;
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
}

export type ElementsAt = (x: number, y: number) => readonly DropElement[];

/** The chat box among the elements under a point, top first: a dragged card or dot may sit over it. */
export function chatBoxIn(elements: readonly DropElement[]): DropElement | null {
  for (const element of elements) {
    const box = element.closest(`[${CHAT_DROP_ATTR}]`);
    if (box) return box;
  }
  return null;
}

const browserElementsAt: ElementsAt = (x, y) =>
  typeof document === "undefined" ? [] : (document.elementsFromPoint(x, y) as unknown as DropElement[]);

/** Where a mouse, pointer or touch event happened on screen; null when it has no point. */
export function screenPoint(event: unknown): { x: number; y: number } | null {
  if (!event || typeof event !== "object") return null;
  const e = event as { clientX?: unknown; clientY?: unknown; changedTouches?: ArrayLike<{ clientX: number; clientY: number }> };
  if (typeof e.clientX === "number" && typeof e.clientY === "number") return { x: e.clientX, y: e.clientY };
  const touch = e.changedTouches?.[0];
  return touch ? { x: touch.clientX, y: touch.clientY } : null;
}

/** Follows one drag from the map: lights the chat box while the pointer is over it, and says on
 * release whether it was let go there. */
export function chatDropTracker(elementsAt: ElementsAt = browserElementsAt) {
  let over: DropElement | null = null;
  const light = (next: DropElement | null) => {
    if (next === over) return;
    over?.removeAttribute(DROP_OVER_ATTR);
    next?.setAttribute(DROP_OVER_ATTR, "");
    over = next;
  };
  return {
    move(x: number, y: number) {
      light(chatBoxIn(elementsAt(x, y)));
    },
    /** Ends the drag; true when it was let go over the chat box. */
    end(x?: number, y?: number): boolean {
      const hit = x !== undefined && y !== undefined ? chatBoxIn(elementsAt(x, y)) : over;
      light(null);
      return !!hit;
    },
  };
}
