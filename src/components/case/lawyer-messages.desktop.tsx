"use client";

import { MessageCircleMore } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorBox } from "@/components/ui/banner";
import { LawyerMessage } from "./lawyer-message";
import type { LawyerMessagesProps } from "./lawyer-messages";
import { MESSAGE_MAX_LENGTH, useLawyerMessages } from "./use-lawyer-messages";

import { useT } from "@/components/site/language-provider";
export function LawyerMessagesDesktop({ c, requestId, lawyerName, closed, claimId, beforeHire = false }: LawyerMessagesProps) {
  const t = useT();
  const { thread, messages, post, draft, setDraft, documentId, setDocumentId, error, endRef, send, evidenceSharing, eligible, files, confirmingEvidence, setConfirmingEvidence } = useLawyerMessages({ requestId, claimId });
  const documents = evidenceSharing ? files.map((file) => ({ id: file.documentId, name: file.filename })) : c.documents;
  const selected = documents.find((document) => document.id === documentId);

  return (
    <div data-tour="lawyer-messages" className="flex flex-col gap-3 rounded-modal border border-line p-4">
      <div className="flex items-center gap-2 text-[13px] font-medium text-ink">
        <MessageCircleMore size={16} className="text-muted" aria-hidden="true" />
        {t("Messages with {name}", { name: lawyerName })}
      </div>
      <p className="text-[12.5px] leading-[1.6] text-ink-2">
        {beforeHire
          ? t("Ask them anything before you hire. They can see an anonymised summary of your case, not your name or documents.")
          : evidenceSharing
            ? t("New uploads stay private until you send them to {name}.", { name: lawyerName })
            : t("They can already see your case and documents. Ask them anything here.")}
      </p>

      <div className="max-h-[420px] overflow-y-auto">
        {thread.isLoading ? (
          <p className="text-[13px] text-muted">{t("Loading messages…")}</p>
        ) : thread.isError ? (
          <ErrorBox message={t("Couldn't load your messages.")} />
        ) : messages.length === 0 ? (
          <p className="text-[13px] text-muted">{t("No messages yet.")}</p>
        ) : (
          <ul className="flex flex-col gap-3.5">
            {messages.map((m) => (
              <LawyerMessage key={m.id} message={m} requestId={requestId} />
            ))}
          </ul>
        )}
        <div ref={endRef} />
      </div>

      {closed ? (
        <p className="text-[12.5px] text-muted">{t("This engagement has ended. You can still read your messages, but not reply.")}</p>
      ) : (
        <form onSubmit={send} className="flex flex-col gap-2">
          {beforeHire && <p className="text-[12px] text-muted">{t("Don't share contact details. Keep the conversation here until you hire a lawyer.")}</p>}
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) send(e);
            }}
            maxLength={MESSAGE_MAX_LENGTH}
            rows={3}
            placeholder={t("Write to {name}…", { name: lawyerName })}
            aria-label={t("Message to your lawyer")}
            className="w-full resize-none rounded-card border border-line-input bg-transparent px-3.5 py-2.5 text-[13px] text-ink outline-none focus:border-ink"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Documents go only to the lawyer you hired (phase 5b). */}
            {!beforeHire && thread.isSuccess && documents.length > 0 ? (
              <select
                value={documentId}
                disabled={post.isPending}
                onChange={(e) => setDocumentId(e.target.value)}
                aria-label={t("Share a document")}
                className="max-w-[60%] rounded-card border border-line-input bg-transparent px-2.5 py-1.5 text-[12.5px] text-ink-2"
              >
                <option value="">{t("Share a document…")}</option>
                {documents.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            ) : (
              <span />
            )}
            {evidenceSharing && eligible.hasNextPage && (
              <Button type="button" size="sm" disabled={eligible.isFetching} onClick={() => void eligible.fetchNextPage()}>{t("Load more documents")}</Button>
            )}
            <Button type="submit" size="sm" disabled={post.isPending || (!draft.trim() && !documentId)}>
              {post.isPending ? t("Sending…") : t("Send")}
            </Button>
          </div>
          {confirmingEvidence && selected && (
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t("Confirm file sharing")}>
              <p className="min-w-0 break-words text-[12.5px]">{t("Share {file} with {name}?", { file: selected.name, name: lawyerName })}</p>
              <Button type="button" size="sm" onClick={() => setConfirmingEvidence(false)}>{t("Cancel")}</Button>
              <Button type="button" size="sm" onClick={() => send(undefined, true)}>{t("Confirm file sharing")}</Button>
            </div>
          )}
          {error && <ErrorBox message={error} />}
          {evidenceSharing && eligible.isError && (
            <Button type="button" size="sm" onClick={() => void eligible.refetch()}>{t("Retry loading files")}</Button>
          )}
        </form>
      )}
    </div>
  );
}
