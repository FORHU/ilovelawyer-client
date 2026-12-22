"use client";

import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from "react";
import { createLongPress, isPressPointer, type LongPress } from "./long-press";

/**
 * Long press (about half a second, finger or pen only) on whatever `bind` is spread on. A short
 * tap, a scroll (the finger moves more than 10px, or the browser takes the touch over) or a mouse
 * never fires it. While a press is held `pressing` is true, for a pressed look. The phone's own long
 * press menu (Android's context menu) is held back after a touch so the two don't show together;
 * a right click with a mouse still gets the browser's menu.
 */
export function useLongPress(onLongPress: () => void) {
  const [pressing, setPressing] = useState(false);
  const callback = useRef(onLongPress);
  const lastPointer = useRef("");
  const press = useRef<LongPress | null>(null);

  useEffect(() => {
    callback.current = onLongPress;
  });

  useEffect(() => {
    const p = createLongPress({ onLongPress: () => callback.current(), onPressChange: setPressing });
    press.current = p;
    // A press still running when the message goes away (deleted, or the chat reloads).
    return () => p.cancel();
  }, []);

  return {
    pressing,
    bind: {
      onPointerDown: (e: PointerEvent) => {
        lastPointer.current = e.pointerType;
        press.current?.down(e);
      },
      onPointerMove: (e: PointerEvent) => press.current?.move(e),
      onPointerUp: (e: PointerEvent) => press.current?.up(e),
      onPointerCancel: () => press.current?.cancel(),
      onContextMenu: (e: MouseEvent) => {
        if (isPressPointer(lastPointer.current)) e.preventDefault();
      },
    },
  };
}
