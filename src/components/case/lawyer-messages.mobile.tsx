"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ArrowUp, FileText, MessageCircleMore, Paperclip, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorBox } from "@/components/ui/banner";
import { BottomSheet, SheetRow } from "@/components/mobile/bottom-sheet";
import { ChatBar, ChatScreen, ComposerButton, ComposerPill } from "@/components/mobile/chat";
import { useBodyScrollLock } from "@/components/mobile/use-body-scroll-lock";
import { LawyerMessage } from "./lawyer-message";
import type { LawyerMessagesProps } from "./lawyer-messages";
import { MESSAGE_MAX_LENGTH, useLawyerMessages } from "./use-lawyer-messages";

import { useT } from "@/components/site/language-provider";
/** The phone's thread with a lawyer: a card on the page (who, the latest message, an unread count)
 * that opens the conversation as a full screen. Messages are marked read when that screen opens. */
export function LawyerMessagesMobile(props: LawyerMessagesProps) {
  const t = useT();
  const { requestId, claimId, lawyerName, closed } = props;
  const [open, setOpen] = useState(false);
  const { thread, messages, unread } = useLawyerMessages({ requestId, claimId, markReadWhen: open });
  const last = messages.at(-1);
  const preview = last ? (last.body ?? last.document?.filename ?? "") : "";

  return (
    <section data-tour="lawyer-messages" className="flex flex-col gap-3 rounded-modal border border-line p-4">
      <div className="flex items-center gap-2 text-[14px] font-medium text-ink">
        <MessageCircleMore size={18} className="text-muted" aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate">{t("Messages with {name}", { name: lawyerName })}</span>
        {unread > 0 && (
          <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-error px-1.5 text-[11px] text-white" aria-label={t("{n} unread", { n: unread })}>
            {unread}
          </span>
        )}
      </div>
      <p className="line-clamp-2 text-[14px] leading-[1.5] text-ink-2">
        {thread.isLoading
          ? t("Loading messages…")
          : thread.isError
            ? t("Couldn't load your messages.")
            : last
              ? `${last.author.side === "CLIENT" ? t("You: ") : ""}${preview}`
              : props.beforeHire
                ? t("Ask them anything before you hire.")
                : t("No messages yet. Ask them anything.")}
      </p>
      <Button variant="outline" size="lg" className="w-full" onClick={() => setOpen(true)}>
        {closed ? t("Read messages") : t("Open messages")}
      </Button>
      {open && <MessagesScreen {...props} onClose={() => setOpen(false)} />}
    </section>
  );
}

/** The conversation, over the whole screen. Opened from the card; the back button closes it. */
function MessagesScreen({ c, requestId, claimId, lawyerName, closed, beforeHire = false, onClose }: LawyerMessagesProps & { onClose: () => void }) {
  const t = useT();
  const { thread, messages, post, draft, setDraft, documentId, setDocumentId, error, send, evidenceSharing, eligible, files, confirmingEvidence, setConfirmingEvidence } = useLawyerMessages({ requestId, claimId, markReadWhen: false });
  const [picking, setPicking] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  useBodyScrollLock();

  // Opens at the latest message, and keeps it in view as new ones arrive.
  useEffect(() => {
    panel.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [messages.length]);
  // The box grows with what is typed, up to a few lines.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [draft]);

  const documents = evidenceSharing ? files.map((file) => ({ id: file.documentId, name: file.filename })) : c.documents;
  const shared = documents.find((d) => d.id === documentId);
  // Documents go only to the lawyer you hired (phase 5b).
  const canShare = !beforeHire && thread.isSuccess && (evidenceSharing || documents.length > 0);

  return createPortal(
    <div ref={panel} role="dialog" aria-modal="true" aria-label={t("Messages with {name}", { name: lawyerName })} tabIndex={-1} className="fixed inset-0 z-50 flex flex-col bg-surface outline-none">
      <header className="keyboard-hide flex shrink-0 items-center gap-1 border-b border-line px-2 pt-[env(safe-area-inset-top)]">
        <button type="button" aria-label={t("Back")} onClick={onClose} data-no-tap className="flex size-11 shrink-0 items-center justify-center rounded-full active:bg-chip">
          <ArrowLeft size={20} aria-hidden="true" />
        </button>
        <div className="min-w-0 flex-1 py-2">
          <h2 className="truncate font-display text-[18px] leading-[1.25] tracking-[-0.01em]">{lawyerName}</h2>
          <p className="truncate text-[12px] text-ink-2">{beforeHire ? t("Before you hire · they see an anonymised summary") : t("Your lawyer")}</p>
        </div>
      </header>

      <ChatScreen>
        <div ref={log} role="log" aria-label={t("Messages with {name}", { name: lawyerName })} aria-live="polite" className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <div className="flex flex-col gap-4 px-4 py-4">
            {thread.isLoading ? (
              <p className="text-[14px] text-muted">{t("Loading messages…")}</p>
            ) : thread.isError ? (
              <ErrorBox message={t("Couldn't load your messages.")} />
            ) : messages.length === 0 ? (
              <p className="text-[14px] text-muted">{t("No messages yet.")}</p>
            ) : (
              <ul className="flex flex-col gap-4">
                {messages.map((m) => (
                  <LawyerMessage key={m.id} message={m} requestId={requestId} large />
                ))}
              </ul>
            )}
          </div>
        </div>

        <ChatBar>
          {closed ? (
            <p className="py-2 text-center text-[13px] text-muted">{t("This engagement has ended. You can still read your messages, but not reply.")}</p>
          ) : (
            <>
              {beforeHire && <p className="mb-2 px-1 text-[12.5px] leading-[1.4] text-muted">{t("Don't share contact details. Keep the conversation here until you hire a lawyer.")}</p>}
              {error && <ErrorBox message={error} />}
              {shared && (
                <div className="mb-2 flex">
                  <span className="inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-full bg-chip pl-3 pr-1 text-[13px] text-ink">
                    <FileText size={13} className="shrink-0 text-gold" aria-hidden="true" />
                    <span className="truncate">{shared.name}</span>
                    <button type="button" aria-label={t("Don't share {name}", { name: shared.name })} onClick={() => setDocumentId("")} data-no-tap className="flex size-9 items-center justify-center rounded-full active:bg-ink/10">
                      <X size={14} aria-hidden="true" />
                    </button>
                  </span>
                </div>
              )}
              <form onSubmit={send}>
                <ComposerPill>
                  {canShare && (
                    <ComposerButton aria-label={t("Share a document")} disabled={post.isPending} onClick={() => setPicking(true)}>
                      <Paperclip size={20} aria-hidden="true" />
                    </ComposerButton>
                  )}
                  {/* Enter adds a new line; only the send button sends. */}
                  <textarea
                    ref={box}
                    rows={1}
                    value={draft}
                    maxLength={MESSAGE_MAX_LENGTH}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder={t("Write to {name}…", { name: lawyerName })}
                    aria-label={t("Message to your lawyer")}
                    enterKeyHint="enter"
                    // 24px of text + 10px above and below = 44px, the height of the round buttons beside it.
                    className="min-h-11 min-w-0 flex-1 resize-none bg-transparent px-1.5 py-2.5 text-base leading-6 text-ink outline-none placeholder:text-muted"
                  />
                  <ComposerButton type="submit" tone="send" aria-label={t("Send")} disabled={post.isPending || (!draft.trim() && !documentId)}>
                    <ArrowUp size={20} aria-hidden="true" />
                  </ComposerButton>
                </ComposerPill>
              </form>
            </>
          )}
        </ChatBar>
      </ChatScreen>

      <BottomSheet open={picking} onClose={() => setPicking(false)} title={t("Share a document")}>
        {evidenceSharing && <p className="px-4 py-2 text-[13px] text-muted">{t("New uploads stay private until you send them to {name}.", { name: lawyerName })}</p>}
        <SheetRow
          selected={documentId === ""}
          onSelect={() => {
            setDocumentId("");
            setPicking(false);
          }}
        >
          {t("No document")}
        </SheetRow>
        {documents.map((d) => (
          <SheetRow
            key={d.id}
            icon={<FileText size={18} />}
            selected={documentId === d.id}
            onSelect={() => {
              setDocumentId(d.id);
              setPicking(false);
            }}
          >
            {d.name}
          </SheetRow>
        ))}
        {evidenceSharing && eligible.hasNextPage && !eligible.isFetching && (
          <SheetRow onSelect={() => void eligible.fetchNextPage()}>{t("Load more documents")}</SheetRow>
        )}
        {evidenceSharing && eligible.isError && (
          <SheetRow onSelect={() => void eligible.refetch()}>{t("Retry loading files")}</SheetRow>
        )}
      </BottomSheet>
      <BottomSheet open={confirmingEvidence && !!shared} onClose={() => setConfirmingEvidence(false)} title={t("Confirm file sharing")}>
        {shared && <p className="break-words px-4 py-2 text-[13px]">{t("Share {file} with {name}?", { file: shared.name, name: lawyerName })}</p>}
        <SheetRow onSelect={() => send(undefined, true)}>{t("Confirm file sharing")}</SheetRow>
        <SheetRow onSelect={() => setConfirmingEvidence(false)}>{t("Cancel")}</SheetRow>
      </BottomSheet>
    </div>,
    document.body,
  );
}
