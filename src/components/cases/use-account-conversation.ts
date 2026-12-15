"use client";

import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "@/lib/auth/session";
import { useLanguage } from "@/components/site/language-provider";
import { useSite } from "@/components/site/site-provider";
import { useStillHere } from "@/lib/cases/new-case";
import { isCurrentAccount } from "@/lib/store";
import { caseKeys } from "@/lib/cases/queries";
import { useChosenLawyer } from "@/lib/lawyers/chosen-lawyer";
import { isSensitiveInfoConsentError, useSensitiveInfoGate } from "@/lib/consent/sensitive-info";
import { consentKeys } from "@/lib/consent/consents";
import {
  conversationKeys, conversationUuid, fileTurn, getConversation, openConversation, saveMessageDraft, sendTurn, uploadConversationFile,
  type Attachment, type Conversation, type ConversationDocument, type ConversationMessage, type ConversationTurn, type Filing,
} from "@/lib/cases/conversations";

export function useAccountConversation({ id, caseId, onFirstSent }: {
  id?: string;
  caseId?: string;
  onFirstSent?: (id: string) => void;
}) {
  const userId = useSession((s) => s.user?.id);
  const cache = useQueryClient();
  const { t, lang } = useLanguage();
  const site = useSite();
  const ensure = useSensitiveInfoGate();
  const stillHere = useStillHere();
  const created = useRef<string | null>(null);
  const attempt = useRef<{ id: string; text: string; documents: string } | null>(null);
  const [sentDocuments, setSentDocuments] = useState(() => new Map<string, ConversationDocument>());
  const retryTurns = useRef(new Map<string, ConversationTurn>());
  const locked = useRef(false);
  const [accountMessages, setAccountMessages] = useState<ConversationMessage[]>([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const key = caseId ? conversationKeys.forCase(userId, caseId) : conversationKeys.detail(userId, id);
  const query = useQuery({
    queryKey: key,
    enabled: !!userId && !!(caseId || id),
    queryFn: () => {
      const knownId = id ?? cache.getQueryData<Conversation>(key)?.id;
      return knownId ? getConversation(knownId, caseId) : openConversation(conversationUuid(), caseId);
    },
    staleTime: 0,
    refetchInterval: (q) => q.state.data?.documents.some((d) => d.ragStatus === "PENDING") ? 5000 : false,
  });
  const state = caseId || id ? query.data : undefined;

  function assertOwner() {
    if (!isCurrentAccount(userId)) throw new Error(t("Your session has ended. Sign in again."));
  }

  async function remember(value: Conversation) {
    const detail = conversationKeys.detail(userId, value.id);
    const current = caseId ? conversationKeys.forCase(userId, caseId) : detail;
    await cache.cancelQueries({ queryKey: current });
    assertOwner();
    if (caseId && value.accountMessages) {
      const { accountMessages: privateReplies, ...filed } = value;
      if (stillHere()) setAccountMessages(privateReplies);
      cache.setQueryData(current, filed);
    } else {
      if (caseId && stillHere()) setAccountMessages([]);
      cache.setQueryData(current, value);
    }
    if (caseId) void cache.invalidateQueries({ queryKey: detail });
    else if (value.caseId) void cache.invalidateQueries({ queryKey: conversationKeys.forCase(userId, value.caseId) });
    void cache.invalidateQueries({ queryKey: conversationKeys.list(userId) });
    if (value.caseId) {
      void cache.invalidateQueries({ queryKey: caseKeys.all(userId) });
      void cache.invalidateQueries({ queryKey: conversationKeys.map(userId, value.caseId) });
    }
  }

  async function run(label: string, action: () => Promise<void>) {
    if (locked.current) return false;
    locked.current = true;
    setBusy(label);
    setError("");
    try {
      assertOwner();
      await action();
      return true;
    } catch (cause) {
      if (isSensitiveInfoConsentError(cause)) await cache.invalidateQueries({ queryKey: consentKeys.all(userId) });
      if (stillHere() && isCurrentAccount(userId)) setError(cause instanceof Error ? cause.message : t("That didn't work. Try again."));
      return false;
    } finally {
      locked.current = false;
      if (stillHere()) setBusy("");
    }
  }

  async function send(raw: string, files: Attachment[], openForm?: () => void, savedDocuments: string[] = []) {
    const text = raw.trim();
    if ((!text && !files.length && !savedDocuments.length) || ((caseId || id) && !state)) return false;
    return run(t("Sending…"), async () => {
      if (!await ensure({ askAgain: true, onUseForm: openForm })) throw new Error(t("Your message is still here. AI consent is needed to send it."));
      assertOwner();
      created.current ??= conversationUuid();
      const thread = state ?? await openConversation(created.current);
      assertOwner();
      const uploadedIds: string[] = [];
      for (const file of files) {
        if (stillHere()) setBusy(t("Uploading {name}…", { name: file.file.name }));
        const document = await uploadConversationFile(thread.id, file, assertOwner);
        uploadedIds.push(document.id);
        if (caseId && stillHere()) setSentDocuments((previous) => new Map(previous).set(document.id, document));
      }
      const documentIds = [...new Set([...savedDocuments, ...uploadedIds])];
      const documents = JSON.stringify(documentIds);
      if (!attempt.current || attempt.current.text !== text || attempt.current.documents !== documents) {
        attempt.current = { id: conversationUuid(), text, documents };
      }
      if (stillHere()) setBusy(t("Waiting for reply…"));
      assertOwner();
      const turn = { id: attempt.current.id, text: text || undefined, documentIds, language: site.code === "PH" ? undefined : lang };
      const updated = await sendTurn(thread.id, turn, caseId);
      if ([...updated.messages, ...updated.accountMessages ?? []].some((m) => m.replyNeedsRetry && m.replyToId === turn.id)) {
        retryTurns.current.set(turn.id, turn);
      }
      await remember(updated);
      if (updated.caseId && !thread.caseId && userId) useChosenLawyer.getState().attach(updated.caseId, userId);
      attempt.current = null;
      if (!id && !caseId && stillHere()) onFirstSent?.(updated.id);
    });
  }

  function retryPayload(reply: ConversationMessage, accountOnly: boolean): ConversationTurn | undefined {
    if (!reply.replyNeedsRetry || !reply.replyToId) return;
    const saved = retryTurns.current.get(reply.replyToId);
    if (saved) return saved;
    const original = (accountOnly ? accountMessages : state?.messages)?.find((m) => m.role === "user" && m.id === reply.replyToId);
    if (original) return { id: original.id, text: original.text || undefined, documentIds: original.documentIds };
  }

  async function retry(turn: ConversationTurn) {
    if (!state) return false;
    return run(t("Waiting for reply…"), async () => {
      if (!await ensure({ askAgain: true })) throw new Error(t("Your message is still here. AI consent is needed to send it."));
      assertOwner();
      const updated = await sendTurn(state.id, turn, caseId);
      await remember(updated);
      if (![...updated.messages, ...updated.accountMessages ?? []].some((m) => m.replyNeedsRetry && m.replyToId === turn.id)) {
        retryTurns.current.delete(turn.id);
      }
    });
  }

  async function file(filing: Filing) {
    if (!state) return false;
    return run(t("Saving…"), async () => {
      await remember(await fileTurn(state.id, filing, caseId));
      if (filing.destination === "new" || filing.destination === "existing") {
        void cache.invalidateQueries({ queryKey: caseKeys.all(userId) });
        void cache.invalidateQueries({ queryKey: ["conversations", userId, "case"] });
        void cache.invalidateQueries({ queryKey: ["intake-map", userId] });
      }
    });
  }

  async function saveDraft(messageId: string, draft: string) {
    if (!state) return false;
    return run(t("Saving…"), async () => {
      if (caseId && accountMessages.some((m) => m.id === messageId)) {
        const account = await saveMessageDraft(state.id, messageId, draft);
        assertOwner();
        const message = account.messages.find((m) => m.id === messageId);
        if (message && stillHere()) setAccountMessages((current) => current.map((m) => m.id === messageId ? message : m));
        void cache.invalidateQueries({ queryKey: conversationKeys.detail(userId, state.id) });
      } else {
        await remember(await saveMessageDraft(state.id, messageId, draft, caseId));
      }
    });
  }

  return { state, accountMessages, sentDocuments, query, busy, error, setError, send, retry, retryPayload, file, saveDraft, ensure };
}
