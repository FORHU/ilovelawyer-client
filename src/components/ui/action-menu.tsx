"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { MoreHorizontal } from "lucide-react";
import { cn } from "@/lib/cn";

export interface ActionMenuItem {
  label: string;
  icon?: ReactNode;
  onSelect: () => void;
  /** Destructive: shown in the error colour. */
  danger?: boolean;
  /** Not available right now (say, its request is already running). Stays in the menu, dimmed. */
  disabled?: boolean;
}

const MENU_WIDTH = 192;
const GAP = 6;
const EDGE = 8;

interface Placement {
  top: number;
  left: number;
  /** Opens upward when there's no room below the button. */
  up: boolean;
}

/**
 * A "…" button with a small menu under it. The menu is drawn in a portal at the button's screen
 * position, so a scrolling or clipping parent (the cases table scrolls sideways) can never cut it
 * off. It flips above the button near the bottom of the window, and closes on Escape, a click
 * outside, a scroll or a resize, and after a pick. Focus returns to the button.
 *
 * It can also be opened from outside (`open` / `onOpenChange`), as a long press on a phone's chat
 * message does (#425). Then it sits under `anchor` (the message) rather than the button, the touch
 * that opened it neither closes it nor picks an item when the finger lifts, and focus isn't sent
 * back to a button the person never touched.
 */
export function ActionMenu({
  label,
  items,
  className,
  tourId,
  quiet = false,
  open: openProp,
  onOpenChange,
  anchor,
}: {
  label: string;
  items: ActionMenuItem[];
  className?: string;
  tourId?: string;
  /** A borderless "…" for rows that repeat (chat messages): it doesn't draw a circle under each one. */
  quiet?: boolean;
  /** Controlled open state, for opening the menu from outside its button. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** What the menu sits under when opened from outside. Without it, the button. */
  anchor?: RefObject<HTMLElement | null>;
}) {
  const [ownOpen, setOwnOpen] = useState(false);
  const open = openProp ?? ownOpen;
  const [placement, setPlacement] = useState<Placement | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  // Whether the open menu came from its own button (click, Enter, a screen reader) or from outside.
  const fromButton = useRef(false);
  // Opened from outside by a long press, the finger is still down: its lift can send a click to
  // whatever is under it, which may be the menu. Items only act once the menu has had a press or a
  // key of its own.
  const armed = useRef(true);

  const setOpen = useCallback(
    (next: boolean) => {
      if (openProp === undefined) setOwnOpen(next);
      onOpenChange?.(next);
    },
    [openProp, onOpenChange],
  );

  const close = useCallback(
    (restoreFocus = true) => {
      setOpen(false);
      setPlacement(null);
      if (restoreFocus && fromButton.current) button.current?.focus();
      fromButton.current = false;
    },
    [setOpen],
  );

  // Measured once the menu exists, so its real height decides whether it fits below.
  useLayoutEffect(() => {
    if (!open) return;
    armed.current = fromButton.current;
    const target = fromButton.current ? button.current : (anchor?.current ?? button.current);
    if (!target || !menu.current) return;
    const r = target.getBoundingClientRect();
    // A long message can run past the top or bottom of the window: place against the part on screen.
    const b = { top: Math.max(0, r.top), bottom: Math.min(window.innerHeight, r.bottom), right: r.right };
    const height = menu.current.offsetHeight;
    const fitsBelow = b.bottom + GAP + height <= window.innerHeight - EDGE;
    const left = Math.min(Math.max(EDGE, b.right - MENU_WIDTH), window.innerWidth - MENU_WIDTH - EDGE);
    setPlacement({ left, up: !fitsBelow, top: fitsBelow ? b.bottom + GAP : Math.max(EDGE, b.top - GAP - height) });
  }, [open, anchor]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    // pointerdown, not mousedown: a phone sends a made-up mousedown after the finger lifts, and
    // after a long press that would close the menu the press just opened.
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!menu.current?.contains(target) && !button.current?.contains(target)) close(false);
    };
    const onMove = () => close(false);
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    // Capture, so a scroll inside any container (not just the window) closes it.
    window.addEventListener("scroll", onMove, true);
    window.addEventListener("resize", onMove);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("scroll", onMove, true);
      window.removeEventListener("resize", onMove);
    };
  }, [open, close]);

  // Moves focus into the menu once it is placed.
  useEffect(() => {
    if (placement) menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus({ preventScroll: true });
  }, [placement]);

  const onMenuKey = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const entries = Array.from(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
    const at = entries.indexOf(document.activeElement as HTMLElement);
    const next = e.key === "ArrowDown" ? (at + 1) % entries.length : (at - 1 + entries.length) % entries.length;
    entries[next]?.focus();
  };

  return (
    <div className={className}>
      <button
        ref={button}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        data-tour={tourId}
        onClick={() => {
          if (open) return close(false);
          fromButton.current = true;
          setOpen(true);
        }}
        data-no-tap
        className={cn(
          "flex size-11 shrink-0 items-center justify-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-gold",
          quiet
            ? "text-muted hover:bg-chip hover:text-ink aria-expanded:bg-chip aria-expanded:text-ink md:size-8"
            : "border border-line bg-surface text-ink-2 hover:border-line-hover md:size-9",
        )}
      >
        <MoreHorizontal size={16} aria-hidden />
      </button>
      {open &&
        createPortal(
          <div
            ref={menu}
            role="menu"
            aria-label={label}
            onKeyDown={(e) => {
              armed.current = true;
              onMenuKey(e);
            }}
            onPointerDown={() => {
              armed.current = true;
            }}
            // Drawn invisibly first so it can be measured, then placed.
            style={{ position: "fixed", top: placement?.top ?? 0, left: placement?.left ?? 0, width: MENU_WIDTH, visibility: placement ? "visible" : "hidden" }}
            className={cn("z-50 flex flex-col overflow-hidden rounded-card border border-line bg-surface py-1 shadow-modal", placement?.up && "origin-bottom")}
          >
            {items.map((item) => (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                disabled={item.disabled}
                onClick={() => {
                  if (!armed.current) return;
                  close();
                  item.onSelect();
                }}
                className={cn(
                  "flex min-h-11 items-center gap-2.5 px-4 text-left text-[13px] hover:bg-subtle focus-visible:bg-subtle focus-visible:outline-none disabled:opacity-40 md:min-h-9",
                  item.danger ? "text-error" : "text-ink",
                )}
              >
                {item.icon}
                {item.label}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </div>
  );
}
