"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useT } from "@/components/site/language-provider";
import { errorKey } from "@/lib/api/fetch";
import { useSession } from "@/lib/auth/session";
import { msg } from "@/lib/i18n/msg";
import {
  documentsRead,
  evidenceKey,
  evidenceStatusKey,
  missingEvidenceKey,
  noteStatusOf,
  stillWorking,
  useAddEvidenceMutation,
  useDismissSuggestionMutation,
  useDocumentNoteMutation,
  useEvidenceDoneMutation,
  useEvidenceQuery,
} from "@/lib/cases/evidence";
import { confirmDraft, datesOf, listDrafts, removeDraft, sameDate, saveDraftNote, stageEmail, type EvidenceDraft, type ProofDate } from "@/lib/cases/evidence-drafts";
import type { GmailCaseImport } from "@/lib/gmail/api";
import { checkFiles, refusedMessage, useLimitsQuery } from "@/lib/cases/limits";
import { caseKeys, useCaseQuery, useDeleteDocumentMutation } from "@/lib/cases/queries";
import { useQuestionsStatusQuery } from "@/lib/cases/questions";
import { useOnline } from "@/lib/use-online";
import type { CaseDocument } from "@/lib/types";

/** How often to look again while a document is being read or its note drafted. */
const WORKING_POLL_MS = 4000;
/** How long to keep looking after the last upload: a note that hasn't come by then isn't coming. */
const WORKING_PATIENCE_MS = 3 * 60 * 1000;

/** A file that didn't upload, kept to try again. */
export interface FailedUpload {
  draftId?: string;
  file: File;
  reason: string;
  suggestionId?: string;
}

/** Everything the evidence screen does, apart from how it's laid out: the suggestions, adding proof
 * (from a card, tagged with it, or freely), what's uploading or failed, notes, removing, and Done. */
export function useEvidence(caseId: string) {
  const t = useT();
  const userId = useSession((s) => s.user?.id);
  const queryClient = useQueryClient();
  const evidence = useEvidenceQuery(caseId);
  const caseQuery = useCaseQuery(caseId);
  const questions = useQuestionsStatusQuery(caseId);
  const { data: limits } = useLimitsQuery();
  const online = useOnline();

  const add = useAddEvidenceMutation(caseId);
  const dismiss = useDismissSuggestionMutation(caseId);
  const note = useDocumentNoteMutation(caseId);
  const done = useEvidenceDoneMutation(caseId);
  const remove = useDeleteDocumentMutation(caseId);

  const [uploading, setUploading] = useState<{ name: string; suggestionId?: string }[]>([]);
  const [failed, setFailed] = useState<FailedUpload[]>([]);
  const [refused, setRefused] = useState<string[]>([]);
  // A translation key (or the API's own text), so it follows the language when that is switched.
  const [error, setError] = useState("");
  const [reviewedDates, setReviewedDates] = useState<Record<string, ProofDate[]>>({});
  /** The dates ticked on a waiting file, of the ones it still offers. */
  const reviewedDatesFor = (draft: EvidenceDraft) =>
    datesOf(draft).filter((date) => reviewedDates[draft.id]?.some((ticked) => sameDate(ticked, date)));
  const draftKey = [...caseKeys.all(userId), "evidence-drafts", caseId];
  const [watchUntil, setWatchUntil] = useState(() => Date.now() + WORKING_PATIENCE_MS);
  const drafts = useQuery({
    queryKey: draftKey,
    queryFn: () => listDrafts(caseId),
    enabled: !!userId,
    refetchInterval: (query) => Date.now() < watchUntil && query.state.data?.some((draft) => !datesOf(draft).length)
      ? WORKING_POLL_MS : false,
  });
  const refreshDrafts = () => queryClient.invalidateQueries({ queryKey: draftKey });
  const dropping = useMutation({ mutationFn: (id: string) => removeDraft(caseId, id), onSuccess: refreshDrafts,
    onError: (err) => setError(errorKey(err, "")) });
  const [noteEditor, setNoteEditor] = useState<string | null>(null);
  const pendingNote = useMutation({ mutationFn: ({ id, note }: { id: string; note: string }) => saveDraftNote(caseId, id, note),
    onSuccess: async () => { await refreshDrafts(); setNoteEditor(null); },
  });
  const editingDraft = drafts.data?.some((draft) => draft.id === noteEditor) ?? false;
  const finishingRef = useRef(false);
  const [stagingEmails, setStagingEmails] = useState(0);
  const [committing, setCommitting] = useState(false);
  const [finished, setFinished] = useState(false);
  // The voice memo recorder and the Gmail picker: closed (undefined), open for no suggestion (null),
  // or open for the suggestion the memo or email will fill.
  const [memoFor, setMemoFor] = useState<string | null | undefined>(undefined);
  const [emailFor, setEmailFor] = useState<string | null | undefined>(undefined);
  // When the screen opened, and whether it has stopped looking: a note that hasn't come by then
  // shows as none ("Add a note") rather than a spinner that never ends (noteStatusOf).
  const [openedAt] = useState(() => Date.now());
  const [gaveUp, setGaveUp] = useState(false);

  // Newest first: what was just added is at the top.
  const documents = [...(caseQuery.data?.documents ?? [])].sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
  const working = stillWorking(documents);
  useEffect(() => {
    if (!working) return;
    const tick = setInterval(() => {
      if (Date.now() > watchUntil) {
        setGaveUp(true);
        return clearInterval(tick);
      }
      void queryClient.invalidateQueries({ queryKey: caseKeys.detail(userId, caseId) });
    }, WORKING_POLL_MS);
    return () => clearInterval(tick);
  }, [working, watchUntil, queryClient, userId, caseId]);

  // A document just read or noted may have filled a suggestion: read them again, so the count and
  // the ticks follow without a reload.
  const read = caseQuery.data && documentsRead(caseQuery.data.documents);
  const lastRead = useRef(read);
  useEffect(() => {
    // Only suggestions already here: with none, reading them again would start them (an AI call), and
    // after a failed start that's the client's to try again.
    if (lastRead.current !== undefined && read !== lastRead.current && queryClient.getQueryData(evidenceKey(userId, caseId))) {
      void queryClient.invalidateQueries({ queryKey: missingEvidenceKey(userId, caseId) });
      void queryClient.invalidateQueries({ queryKey: evidenceKey(userId, caseId) });
      void queryClient.invalidateQueries({ queryKey: evidenceStatusKey(userId, caseId) });
    }
    lastRead.current = read;
  }, [read, queryClient, userId, caseId]);

  /** `onUploaded` runs once every file went up (none failed). */
  function upload(files: File[], suggestionId?: string, onUploaded?: () => void, resume?: { file: File; draftId: string }) {
    if (!online) return;
    const { accepted, refused: turnedAway } = checkFiles(files, limits);
    setRefused(turnedAway);
    if (!accepted.length) return;
    setError("");
    setUploading((now) => [...now, ...accepted.map((f) => ({ name: f.name, suggestionId }))]);
    void add.mutateAsync({ files: accepted, suggestionId, resume }).then(({ failed: notUploaded }) => {
      setFailed(now => [...now, ...notUploaded.map(f => ({ ...f, suggestionId }))]);
      if (!notUploaded.length) onUploaded?.();
    }).catch(err => setError(errorKey(err, msg("We couldn’t upload that. Try again.")))).finally(async () => {
      setWatchUntil(Date.now() + WORKING_PATIENCE_MS);
      await refreshDrafts();
      setUploading(now => {
        const next = [...now];
        for (const f of accepted) {
          const i = next.findIndex(u => u.name === f.name && u.suggestionId === suggestionId);
          if (i >= 0) next.splice(i, 1);
        }
        return next;
      });
    });
  }

  /** What an email import changes: the case's documents and which suggestions are filled. */
  const refreshAfterImport = () => {
    void queryClient.invalidateQueries({ queryKey: caseKeys.detail(userId, caseId) });
    void queryClient.invalidateQueries({ queryKey: evidenceKey(userId, caseId) });
    void queryClient.invalidateQueries({ queryKey: evidenceStatusKey(userId, caseId) });
    setWatchUntil(Date.now() + WORKING_PATIENCE_MS);
    setGaveUp(false);
  };

  return {
    caseId,
    evidence,
    suggestions: evidence.data?.suggestions ?? [],
    memoFor,
    openMemo: (suggestionId: string | null) => setMemoFor(suggestionId),
    closeMemo: () => setMemoFor(undefined),
    /** Adds the recorded memo (tagged with its suggestion), and closes the recorder once it's up. */
    addMemo: (file: File) => upload([file], memoFor ?? undefined, () => setMemoFor(undefined)),
    addingMemo: add.isPending,
    emailFor,
    openEmail: (suggestionId: string | null) => setEmailFor(suggestionId),
    closeEmail: () => setEmailFor(undefined),
    documents,
    drafts: drafts.data ?? [],
    noteEditor, editingDraft, savingDraftNote: pendingNote.isPending, draftNoteFailed: pendingNote.isError,
    editDraftNote: (id: string | null) => { pendingNote.reset(); setNoteEditor(id); },
    saveDraftNote: (id: string, note: string) => pendingNote.mutate({ id, note }),
    loadingDrafts: drafts.isFetching || drafts.isPending || drafts.isError || stagingEmails > 0,
    draftError: drafts.isError ? t(errorKey(drafts.error, "")) : "",
    reloadDrafts: drafts.refetch,
    removeDraft: dropping.mutate,
    dropping: dropping.isPending,
    stageEmail: async (input: GmailCaseImport) => {
      setStagingEmails(count => count + 1);
      try { return await stageEmail(caseId, input); }
      finally {
        setWatchUntil(Date.now() + WORKING_PATIENCE_MS);
        await refreshDrafts();
        setStagingEmails(count => count - 1);
      }
    },
    /** Where a document's note is, waiting on it only while the screen still looks. */
    noteStatus: (doc: CaseDocument) => noteStatusOf(doc, { gaveUp, at: openedAt }),
    questions: questions.data,
    online,
    uploading,
    failed,
    rejected: refused.map((name) => refusedMessage(name, limits)),
    error: error && t(error),
    finished,
    /** Adds files: from a suggestion's card (tagged with it) or + Add proof. */
    upload,
    retry: (item: FailedUpload) => {
      setFailed((now) => now.filter((f) => f !== item));
      upload([item.file], item.suggestionId, undefined, item.draftId ? { file: item.file, draftId: item.draftId } : undefined);
    },
    forget: (item: FailedUpload) => {
      const forget = () => setFailed(now => now.filter(f => f !== item));
      if (item.draftId) dropping.mutate(item.draftId, { onSuccess: forget });
      else forget();
    },
    setDismissed: (suggestionId: string, dismissed: boolean) => dismiss.mutate({ suggestionId, dismissed }),
    dismissing: dismiss.isPending,
    saveNote: (documentId: string, text: string, onSaved: () => void) =>
      note.mutate(
        { documentId, note: text },
        { onSuccess: onSaved, onError: (err) => setError(errorKey(err, msg("We couldn’t save your note. Try again."))) },
      ),
    savingNote: note.isPending,
    remove: (documentId: string) =>
      remove.mutate(documentId, { onError: (err) => setError(errorKey(err, msg("We couldn’t remove that. Try again."))) }),
    removing: remove.isPending,
    /** Done: the case is read again over the new proof, then the checklist shows. */
    reviewedDatesFor,
    chooseDate: (id: string, date: ProofDate, ticked: boolean) =>
      setReviewedDates((entries) => {
        const others = (entries[id] ?? []).filter((d) => !sameDate(d, date));
        return { ...entries, [id]: ticked ? [...others, date] : others };
      }),
    finish: async () => {
      if (finishingRef.current || editingDraft || pendingNote.isPending || stagingEmails || drafts.isFetching || dropping.isPending || uploading.length || failed.length || !drafts.isSuccess) return;
      finishingRef.current = true;
      setCommitting(true);
      setError("");
      try {
        for (const draft of drafts.data) await confirmDraft(caseId, draft.id, reviewedDatesFor(draft));
        await done.mutateAsync();
        setFinished(true);
      } catch (err) {
        setError(errorKey(err, msg("We couldn’t finish just now. Try again.")));
      } finally {
        await refreshDrafts();
        refreshAfterImport();
        setCommitting(false);
        finishingRef.current = false;
      }
    },
    skip: () => setFinished(true),
    finishing: committing,
    addMore: () => setFinished(false),
  };
}

export type EvidenceController = ReturnType<typeof useEvidence>;
