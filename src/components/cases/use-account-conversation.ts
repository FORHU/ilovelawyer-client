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
  type Attachment, type Conversation, type Filing,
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
  const locked = useRef(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const key = caseId ? conversationKeys.forCase(userId, caseId) : conversationKeys.detail(userId, id);
  const query = useQuery({
    queryKey: key,
    enabled: !!userId && !!(caseId || id),
    queryFn: () => {
      const knownId = id ?? cache.getQueryData<Conversation>(key)?.id;
      return knownId ? getConversation(knownId) : openConversation(conversationUuid(), caseId);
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
    const linked = value.caseId ? conversationKeys.forCase(userId, value.caseId) : null;
    await Promise.all([cache.cancelQueries({ queryKey: detail }), ...(linked ? [cache.cancelQueries({ queryKey: linked })] : [])]);
    assertOwner();
    cache.setQueryData(detail, value);
    if (linked) cache.setQueryData(linked, value);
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
        uploadedIds.push((await uploadConversationFile(thread.id, file, assertOwner)).id);
      }
      const documentIds = [...new Set([...savedDocuments, ...uploadedIds])];
      const documents = JSON.stringify(documentIds);
      if (!attempt.current || attempt.current.text !== text || attempt.current.documents !== documents) {
        attempt.current = { id: conversationUuid(), text, documents };
      }
      if (stillHere()) setBusy(t("Waiting for reply…"));
      assertOwner();
      const updated = await sendTurn(thread.id, { id: attempt.current.id, text: text || undefined, documentIds, language: site.code === "PH" ? undefined : lang });
      await remember(updated);
      if (updated.caseId && !thread.caseId && userId) useChosenLawyer.getState().attach(updated.caseId, userId);
      attempt.current = null;
      if (!id && !caseId && stillHere()) onFirstSent?.(updated.id);
    });
  }

  async function file(filing: Filing) {
    if (!state) return false;
    return run(t("Saving…"), async () => {
      await remember(await fileTurn(state.id, filing));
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
      await remember(await saveMessageDraft(state.id, messageId, draft));
    });
  }

  return { state, query, busy, error, setError, send, file, saveDraft, ensure };
}
