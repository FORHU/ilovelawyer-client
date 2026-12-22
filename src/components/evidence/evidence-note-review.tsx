"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { useOpenDocument } from "@/components/case/document-row";
import { useT } from "@/components/site/language-provider";
import { useSession } from "@/lib/auth/session";
import { ApiError } from "@/lib/api/fetch";
import { caseKeys } from "@/lib/cases/queries";
import { useKrEvidenceAiAllowed } from "@/lib/consent/kr-ai-query";
import { noteStatusOf } from "@/lib/cases/evidence";
import { NOTE_WAIT_MS, reviewNote, reviewOf, type NoteAction } from "@/lib/cases/evidence-note-review";
import type { Case, CaseDocument } from "@/lib/types";
import { NoteDictation } from "./note-tools";

/** `outlined`: the trigger as a soft outline button (#410, the Documents tab's file sheet) instead of quiet text.
 * Its label carries the file name, so it may wrap there. */
export function EvidenceNoteReview({ caseId, document: doc, outlined = false }: { caseId: string; document: CaseDocument; outlined?: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return <div className="min-w-0">
    <Button ref={trigger} type="button" variant={outlined ? "soft" : "quiet"} size="sm" className={outlined ? "h-auto! min-h-[38px] max-w-full whitespace-normal! py-2 text-left [overflow-wrap:anywhere]" : undefined} aria-expanded={open} onClick={() => setOpen(!open)}>{t("Review note for {name}", { name: doc.name })}</Button>
    {open && <ReviewFields key={doc.id} caseId={caseId} doc={doc} close={() => { setOpen(false); trigger.current?.focus(); }} />}
  </div>;
}

type Edit = { action: "EDIT" | "MANUAL"; revision: number; text: string };
function ReviewFields({ caseId, doc, close }: { caseId: string; doc: CaseDocument; close: () => void }) {
  const t = useT();
  const userId = useSession(s => s.user?.id);
  const queryClient = useQueryClient();
  const key = caseKeys.detail(userId, caseId);
  const opener = useOpenDocument(caseId, [doc]);
  const review = reviewOf(doc);
  const pendingSuggestion = review.status === "SUGGESTED" && !!review.suggestion;
  const [editor, setEditor] = useState<Edit | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  const [feedback, setFeedback] = useState(false);
  const aiAllowed = useKrEvidenceAiAllowed();
  const processing = noteStatusOf(doc);
  const waiting = aiAllowed && review.status === "NONE" && (processing === "reading" || processing === "drafting");
  useEffect(() => {
    if (!waiting || timedOut) return;
    const timer = setTimeout(() => setTimedOut(true), NOTE_WAIT_MS);
    const poll = setInterval(() => { void queryClient.invalidateQueries({ queryKey: caseKeys.detail(userId, caseId) }); }, 2000);
    return () => { clearTimeout(timer); clearInterval(poll); };
  }, [waiting, timedOut, queryClient, userId, caseId]);
  const mutation = useMutation({
    mutationFn: (input: { action: NoteAction; revision: number; note?: string }) => reviewNote(caseId, doc.id, input.action, input.revision, input.note),
    onSuccess: result => {
      queryClient.setQueryData<Case>(key, old => old && { ...old, documents: old.documents.map(d => d.id === result.documentId ? { ...d, note: result.note, noteBy: result.noteBy, noteReview: result.noteReview } : d) });
      setEditor(null); setFeedback(true);
      void queryClient.invalidateQueries({ queryKey: key });
    },
    onError: () => { void queryClient.invalidateQueries({ queryKey: key }); },
  });
  const conflicting = mutation.error instanceof ApiError && mutation.error.status === 409;
  const begin = (action: Edit["action"], text: string) => { mutation.reset(); setFeedback(false); setEditor({ action, revision: review.revision, text }); };
  // Keep text and revision together throughout editing, even when a background read finds a new suggestion.
  const manual = review.status === "NONE" || review.status === "DECLINED";
  const effective = editor ?? (manual && (!waiting || timedOut) && !feedback ? { action: "MANUAL" as const, revision: review.revision, text: "" } : null);
  return <section className="my-2 space-y-2 rounded-xl border border-line bg-subtle p-3 text-sm" aria-label={t("Evidence note")}>
    <div className="flex flex-wrap items-center gap-2"><span className="break-all font-medium">{doc.name}</span>
      <Button type="button" variant="quiet" size="sm" onClick={() => opener.open(doc.id)} disabled={!!opener.openingId}>{t("Open original")}</Button></div>
    {opener.failure && <p role="alert" className="text-error">{opener.failure.message}</p>}{opener.modal}
    {pendingSuggestion && <div><p className="font-medium">{t("AI suggestion · unconfirmed")}</p><p className="whitespace-pre-wrap">{review.suggestion}</p>
      <p className="text-ink-2">{t("Check the wording against the original. Leave any uncertain date open.")}</p></div>}
    {review.suggestionDecision === "DECLINED" && <p>{t("Suggestion declined")}</p>}
    {!pendingSuggestion && doc.note && <div><p className="font-medium">{review.status === "ACCEPTED" ? t("You accepted this suggestion") : review.status === "EDITED" ? t("You corrected this suggestion") : t("Your note")}</p><p className="whitespace-pre-wrap">{doc.note}</p></div>}
    {waiting && !timedOut && !editor && <p role="status">{t("Reading it…")}</p>}
    <fieldset disabled={mutation.isPending} className="min-w-0 space-y-2">
      {!effective && <div className="flex flex-wrap gap-2">
        {pendingSuggestion && <><Button type="button" size="sm" variant="soft" onClick={() => mutation.mutate({ action: "ACCEPT", revision: review.revision })}>{t("Accept suggestion")}</Button>
          <Button type="button" size="sm" variant="soft" onClick={() => begin("EDIT", review.suggestion ?? "")}>{t("Edit suggestion")}</Button>
          <Button type="button" size="sm" variant="quiet" onClick={() => mutation.mutate({ action: "DECLINE", revision: review.revision })}>{t("Decline suggestion")}</Button></>}
        <Button type="button" size="sm" variant="quiet" onClick={() => begin("MANUAL", pendingSuggestion ? "" : doc.note ?? "")}>{pendingSuggestion || !doc.note ? t("Write my own note") : t("Edit note")}</Button>
      </div>}
      {effective && <><label className="block font-medium">{t("Add a few words about what this shows")}<textarea className="mt-1 block w-full rounded-lg border border-line-input bg-surface p-2 text-base" maxLength={500} rows={3} value={effective.text} onChange={e => setEditor({ ...effective, text: e.target.value })} /></label>
        <NoteDictation disabled={mutation.isPending} onWords={words => setEditor(current => ({ ...effective, ...current, text: [current?.text ?? effective.text, words].filter(Boolean).join(" ").slice(0, 500) }))} />
        <Button type="button" variant="primary" size="sm" disabled={!effective.text.trim() || conflicting} onClick={() => mutation.mutate({ action: effective.action, revision: effective.revision, note: effective.text.trim() })}>{t("Save note")}</Button>
        {editor && <Button type="button" variant="quiet" size="sm" onClick={() => { setEditor(null); mutation.reset(); }}>{t("Cancel")}</Button>}
      </>}
    </fieldset>
    {conflicting ? <div role="alert">{t("This note changed. Review the latest version before saving.")} <Button type="button" size="sm" variant="quiet" onClick={async () => { await queryClient.invalidateQueries({ queryKey: key }); setEditor(null); mutation.reset(); }}>{t("Reload note")}</Button></div>
      : mutation.isError && <p role="alert" className="text-error">{t("Could not save this note. Try again.")}</p>}
    {feedback && <p role="status">{t("Review saved")}</p>}
    <Button type="button" size="sm" variant="quiet" onClick={close}>{t("Close")}</Button>
  </section>;
}