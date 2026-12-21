"use client";

import { useState } from "react";
import { AlertTriangle, Copy, MessageCircle, Package, X } from "lucide-react";
import { useT } from "@/components/site/language-provider";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { TextArea } from "@/components/ui/input";
import { toast } from "@/lib/toast";
import { PACK_COLOR } from "@/lib/cases/case-map";
import { riskyWords, type ReplyPack } from "@/lib/cases/reply-pack";

/** The pill that opens the reply pack: "Reply pack · 3", once something is in it. */
export function ReplyPackPill({ count, onOpen }: { count: number; onOpen: () => void }) {
  const t = useT();
  if (count === 0) return null;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="pointer-events-auto flex h-9 items-center gap-2 rounded-full bg-surface/90 px-3 text-xs font-semibold text-ink shadow-sm backdrop-blur-sm hover:bg-surface focus-visible:outline-2"
    >
      <Package aria-hidden className="size-4" style={{ color: PACK_COLOR }} />
      {t("Reply pack · {count}", { count: String(count) })}
      <span className="text-ink-2">{t("Build my reply pack")}</span>
    </button>
  );
}

/**
 * The reply pack: the items the client put in it, their own reply, a check for words that can cost them
 * (an apology, an admission, a promise to pay) and ways on: copy it, or put it in the chat box for the
 * assistant to help with. Kept in this browser only; nothing here is sent to anyone.
 */
export function ReplyPackSheet({
  open,
  onClose,
  pack,
  titleOf,
  onChange,
  onPick,
  onDraftWithAssistant,
}: {
  open: boolean;
  onClose: () => void;
  pack: ReplyPack;
  /** An item's name on the map; null when it has left the map. */
  titleOf: (key: string) => string | null;
  onChange: (pack: ReplyPack) => void;
  /** Shows an item on the map. */
  onPick: (key: string) => void;
  /** Puts words in the chat box (never sends them); absent when the map has no chat. */
  onDraftWithAssistant?: (text: string) => void;
}) {
  const t = useT();
  const items = pack.ids.map((id) => ({ id, title: titleOf(id) })).filter((item): item is { id: string; title: string } => !!item.title);
  const risky = riskyWords(pack.draft);
  const [copied, setCopied] = useState(false);

  const fullText = () =>
    [pack.draft.trim(), items.length ? `${t("Attached")}:\n${items.map((item) => `- ${item.title}`).join("\n")}` : ""].filter(Boolean).join("\n\n");

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(fullText());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(t("Could not copy. Select the text and copy it yourself."));
    }
  };

  const askAssistant = () => {
    if (!onDraftWithAssistant) return;
    const list = items.map((item) => `- ${item.title}`).join("\n");
    const draft = pack.draft.trim();
    onDraftWithAssistant(
      [t("Help me write my reply. Use these items from my case:"), list, draft ? `${t("My draft so far:")}\n${draft}` : ""].filter(Boolean).join("\n\n"),
    );
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title={t("Your reply pack")} subtitle={t("Kept in this browser only. Nothing is sent until you send it yourself.")} size="lg">
      <section className="flex flex-col gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-[1px] text-ink-2">{t("In your pack ({count})", { count: String(items.length) })}</h3>
        {items.length === 0 ? (
          <p className="text-sm text-ink-2">{t("Pick an item on the map, then Add to reply pack.")}</p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {items.map((item) => (
              <li key={item.id} className="flex items-center gap-2 rounded-xl border border-line px-3 py-2 text-sm">
                <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: PACK_COLOR }} />
                <button
                  type="button"
                  onClick={() => {
                    onPick(item.id);
                    onClose();
                  }}
                  className="min-w-0 flex-1 truncate text-left hover:underline"
                >
                  {item.title}
                </button>
                <button
                  type="button"
                  onClick={() => onChange({ ...pack, ids: pack.ids.filter((id) => id !== item.id) })}
                  aria-label={t("Take {name} out of the pack", { name: item.title })}
                  title={t("Take out")}
                  className="grid size-8 shrink-0 place-items-center rounded-md text-ink-2 hover:bg-subtle hover:text-ink"
                >
                  <X aria-hidden className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <label className="flex flex-col gap-2">
        <span className="text-xs font-semibold uppercase tracking-[1px] text-ink-2">{t("Your reply")}</span>
        <TextArea rows={6} value={pack.draft} onChange={(event) => onChange({ ...pack, draft: event.target.value })} placeholder={t("Write what you want to say. Keep to the facts and the dates.")} />
      </label>
      <div role="status" className={`flex gap-2 rounded-xl px-3 py-2.5 text-[13px] leading-relaxed ${risky.length ? "bg-[#c48a00]/12 text-ink" : "bg-subtle text-ink-2"}`}>
        <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" style={{ color: risky.length ? "#c48a00" : undefined }} />
        <div>
          <p className="font-semibold">{t("Check before you send")}</p>
          <p>
            {risky.length
              ? t("Your reply says {words}. Words like these can read as admitting fault or agreeing to pay. Ask your lawyer before you send it.", {
                  words: risky.map((w) => `"${w}"`).join(", "),
                })
              : t("Stick to facts you can show. Don't apologise, admit fault or agree to pay before you've asked your lawyer.")}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="soft" size="sm" onClick={copy} disabled={!pack.draft.trim() && items.length === 0}>
          <Copy aria-hidden className="size-4" />
          {copied ? t("Copied") : t("Copy")}
        </Button>
        {onDraftWithAssistant && (
          <Button variant="dark" size="sm" onClick={askAssistant} disabled={items.length === 0 && !pack.draft.trim()}>
            <MessageCircle aria-hidden className="size-4" />
            {t("Draft it with the assistant")}
          </Button>
        )}
      </div>
    </Modal>
  );
}
