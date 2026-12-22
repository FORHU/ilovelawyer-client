"use client";

import { useEffect, useRef, useState } from "react";
import { useEligibleEvidence, useEngagementMessagesQuery, useMarkEngagementMessagesReadMutation, usePostEngagementMessageMutation } from "@/lib/lawyer-requests/messages";
import { ApiError } from "@/lib/api/fetch";
import { tr } from "@/lib/i18n/translate";

export const MESSAGE_MAX_LENGTH = 5000;

/** The thread with one lawyer, shared by its desktop and mobile views: the messages, the draft, and
 * sending. Seeing the thread marks it read; `markReadWhen` says when it is being seen (always on a
 * desktop, where the thread is on the page; on a phone, once the full screen is open, so the badge
 * isn't cleared by messages nobody has looked at). */
export function useLawyerMessages({ requestId, claimId, markReadWhen = true }: { requestId: string; claimId?: string; markReadWhen?: boolean }) {
  const thread = useEngagementMessagesQuery(requestId, claimId);
  const post = usePostEngagementMessageMutation(requestId, claimId);
  const { mutate: markRead, isPending: marking } = useMarkEngagementMessagesReadMutation(requestId, claimId);
  const [draft, setDraft] = useState("");
  const [selection, setSelection] = useState({ id: "", revisionId: "" });
  const retry = useRef<{ input: string; key: string } | null>(null);
  const evidenceSharing = thread.data?.evidenceSharing === true;
  const eligible = useEligibleEvidence(requestId, evidenceSharing);
  const files = eligible.data?.pages.flatMap(page => page.items) ?? [];
  const documentId = selection.id;
  const [confirmingEvidence, setConfirmingEvidence] = useState(false);
  function setDocumentId(id: string) {
    setSelection({ id, revisionId: files.find(file => file.documentId === id)?.revisionId ?? "" });
    retry.current = null;
    setConfirmingEvidence(false);
  }
  const [error, setError] = useState("");
  const listRef = useRef<HTMLDivElement>(null);

  const messages = thread.data?.data ?? [];
  const unread = thread.data?.unread ?? 0;

  useEffect(() => {
    if (markReadWhen && unread > 0 && !marking) markRead();
  }, [markReadWhen, unread, marking, markRead]);

  // Keeps the latest message in view by scrolling the list itself. scrollIntoView would also scroll
  // the Lawyer tab around it, jumping the page past the status and actions above the thread.
  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages.length]);

  function send(e?: { preventDefault: () => void }, confirmed = false) {
    e?.preventDefault();
    const body = draft.trim();
    if (post.isPending || (!body && !documentId)) return;
    if (documentId && evidenceSharing !== Boolean(selection.revisionId)) {
      setDocumentId("");
      return;
    }
    if (selection.revisionId && !confirmed) {
      setConfirmingEvidence(true);
      return;
    }
    setConfirmingEvidence(false);
    const input = { ...(body ? { body } : {}), ...(documentId ? { documentId } : {}),
      ...(selection.revisionId ? { expectedRevisionId: selection.revisionId } : {}) };
    const signature = JSON.stringify(input);
    if (selection.revisionId && retry.current?.input !== signature) retry.current = { input: signature, key: crypto.randomUUID() };
    setError("");
    post.mutate(
      { ...input, ...(selection.revisionId ? { key: retry.current?.key } : {}) },
      {
        onSuccess: () => {
          setDraft("");
          setDocumentId("");
        },
        onError: (err) => {
          if (err instanceof ApiError && err.code === "EVIDENCE_REVISION_STALE") {
            setDocumentId("");
            void eligible.refetch();
          }
          setError(err instanceof Error ? err.message : tr("Couldn't send your message. Try again."));
        },
      },
    );
  }

  return {
    thread, messages, unread, post, draft, setDraft, documentId, setDocumentId, error, listRef,
    send, evidenceSharing, eligible, files, confirmingEvidence, setConfirmingEvidence,
  };
}
