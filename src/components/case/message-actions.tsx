"use client";

import { useCallback, useRef, useState, type RefObject } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ActionMenu } from "@/components/ui/action-menu";
import { cn } from "@/lib/cn";
import { useLongPress } from "@/lib/use-long-press";
import { deleteQuestion } from "@/lib/cases/chat-actions";
import type { ChatMessage } from "@/lib/types";
import type { Consultation } from "./use-consultation";
import { useT } from "@/components/site/language-provider";

/** What a phone's chat message needs to open its menu with a long press (#425): spread `bind` on
 * the message, put `anchor` on it (the menu opens under it), add `pressedClass` for the look while
 * held, and pass `menu` to its MessageMenu. */
export interface MessageLongPress {
  anchor: RefObject<HTMLDivElement | null>;
  bind: Partial<ReturnType<typeof useLongPress>["bind"]>;
  pressedClass: string;
  menu: { open: boolean; onOpenChange: (open: boolean) => void; anchor: RefObject<HTMLDivElement | null> };
}

/** Text in the message can't be selected and the phone's own callout (Copy, Look Up…) doesn't show,
 * so it never pops up beside the menu; a held message dims and shrinks a little. */
const PRESSABLE = "select-none [-webkit-touch-callout:none] transition-[scale,opacity] duration-150 motion-reduce:transition-none";
const PRESSED = "scale-[0.98] opacity-70 motion-reduce:scale-100";

/** `enabled` is false for a message with no menu to open (MessageMenu): it stays plain, selectable text. */
export function useMessageLongPress(enabled = true): MessageLongPress {
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLDivElement>(null);
  const onLongPress = useCallback(() => {
    // A short buzz where the phone can (Android); iPhones have no vibrate.
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") navigator.vibrate(10);
    setOpen(true);
  }, []);
  const { pressing, bind } = useLongPress(onLongPress);
  return {
    anchor,
    bind: enabled ? bind : {},
    pressedClass: enabled ? cn(PRESSABLE, pressing && PRESSED) : "",
    menu: { open, onOpenChange: setOpen, anchor },
  };
}

/** The "…" beside a chat message: Delete, disabled while the AI is answering (see canDeleteMessage).
 * On a wide screen it shows when the message is hovered or focused (or its menu is open), so a long
 * chat isn't a column of buttons. On a phone (with `longPress`) a long press on the message opens
 * the menu instead, and the "…" is only there for screen readers and keyboards: hidden, it shows
 * when it has keyboard focus. The message it sits in must be a `group`. */
export function MessageMenu({
  m,
  consultation,
  className,
  longPress,
}: {
  m: ChatMessage;
  consultation: Consultation;
  className?: string;
  longPress?: MessageLongPress["menu"];
}) {
  const t = useT();
  // Deleting is all it offers, and only what is on the case can be.
  if (m.offCase) return null;
  return (
    <ActionMenu
      quiet
      label={m.role === "user" ? t("More actions for your message") : t("More actions for this answer")}
      open={longPress?.open}
      onOpenChange={longPress?.onOpenChange}
      anchor={longPress?.anchor}
      className={cn(
        "shrink-0 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:focus-within:opacity-100 md:has-[[aria-expanded=true]]:opacity-100",
        longPress && "sr-only has-[:focus-visible]:not-sr-only",
        className,
      )}
      items={[
        {
          label: t("Delete"),
          icon: <Trash2 size={14} aria-hidden />,
          danger: true,
          disabled: !consultation.canDelete(m),
          onSelect: () => consultation.setConfirmingId(m.id),
        },
      ]}
    />
  );
}

/** Asks before deleting, saying what goes with it. Sits under its message at the chat's full
 * width (not inside the narrow bubble column), same look as the Documents tab's remove question. */
export function DeleteConfirm({ m, consultation }: { m: ChatMessage; consultation: Consultation }) {
  const t = useT();
  const { confirmingId, setConfirmingId, removeMessage, deleting } = consultation;
  if (confirmingId !== m.id) return null;
  return (
    <div
      role="group"
      aria-label={t("Confirm delete")}
      className="flex flex-col gap-3 rounded-xl border border-error-line bg-error-bg px-4 py-3 sm:flex-row sm:items-center"
      onKeyDown={(e) => {
        if (e.key === "Escape") setConfirmingId(null);
      }}
    >
      <p className="flex-1 text-[13px] leading-[1.5] text-error-ink">{deleteQuestion(m)}</p>
      <div className="flex shrink-0 gap-2 max-sm:[&>*]:flex-1">
        <Button variant="soft" size="sm" autoFocus onClick={() => setConfirmingId(null)} disabled={deleting} className="max-md:!h-11">
          {t("Cancel")}
        </Button>
        <Button
          variant="danger"
          size="sm"
          className="!normal-case !text-[13px] !font-semibold tracking-normal max-md:!h-11"
          disabled={deleting || !consultation.canDelete(m)}
          onClick={() => removeMessage(m.id)}
        >
          {deleting ? t("Deleting…") : t("Delete")}
        </Button>
      </div>
    </div>
  );
}
