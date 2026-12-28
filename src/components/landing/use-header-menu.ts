"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { closesMenu } from "@/lib/marketing/landing-nav";

/**
 * A header menu's open state. It closes on Escape (focus goes back to the ☰ button) and on a press
 * outside the menu and its button (focus stays where the press put it).
 */
export function useHeaderMenu<T extends HTMLElement = HTMLElement>() {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<T>(null);

  const close = useCallback((restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) button.current?.focus();
  }, []);
  const toggle = useCallback(() => setOpen((o) => !o), []);

  useEffect(() => {
    if (!open) return;
    const isInside = (target: unknown) =>
      target instanceof Node && (!!menu.current?.contains(target) || !!button.current?.contains(target));
    const onEvent = (e: KeyboardEvent | PointerEvent) => {
      const why = closesMenu({ type: e.type, key: "key" in e ? e.key : undefined, target: e.target }, isInside);
      if (why) close(why === "escape");
    };
    document.addEventListener("keydown", onEvent);
    document.addEventListener("pointerdown", onEvent);
    return () => {
      document.removeEventListener("keydown", onEvent);
      document.removeEventListener("pointerdown", onEvent);
    };
  }, [open, close]);

  return { open, toggle, close, button, menu };
}
