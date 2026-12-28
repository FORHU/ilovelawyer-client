"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { directoryHref } from "@/components/lawyers/case-route";
import { StoryUploadStatus } from "@/components/story/story-files";
import { Camera, Check, FileText, Image as ImageIcon, Loader2, Lock, Mail, Mic, Plus, Sparkles, WifiOff } from "lucide-react";
import { Button, buttonClass } from "@/components/ui/button";
import { ChatBar, ChatScreen } from "@/components/mobile/chat";
import { FilePicker } from "@/components/ui/file-picker";
import { ResidentNumberWarning } from "@/components/ui/resident-number-warning";
import { useDevice } from "@/components/device/device-provider";
import { useT } from "@/components/site/language-provider";
import { cn } from "@/lib/cn";
import { msg } from "@/lib/i18n/msg";
import { SOURCE_ACCEPT, SOURCE_ACTION, checklistOf, evidenceErrorMessage, type EvidenceSuggestion } from "@/lib/cases/evidence";
import type { CaseDocument } from "@/lib/types";
import { GmailImportModal } from "@/components/gmail/gmail-import-modal";
import { BottomSheet } from "@/components/mobile/bottom-sheet";
import { MainMenuButton } from "@/components/shell/main-menu";
import { CaseRail, CaseSheetButton } from "@/components/steps/case-rail";
import { StepPage, StepTopRow } from "@/components/steps/step-page";
import { FailedIcon, failureMessage } from "@/components/case/document-row";
import { datesOf, type EvidenceDraft } from "@/lib/cases/evidence-drafts";
import { useSite } from "@/components/site/site-provider";
import { EvidenceNoteReview } from "./evidence-note-review";
import { NoteDictation, StagedOriginal } from "./note-tools";
import { HeldEvidencePanel } from "./held-evidence-panel";
import { MemoRecorder } from "./memo-recorder";
import { useEvidence, type EvidenceController } from "./use-evidence";

/** The evidence step after the questions (/cases/:id/evidence): proof suggested from the client's
 * story and answers, added by photo or file, each with a short note the AI drafts and the client can
 * change. Phone and desktop share the screen; on a phone Done sits in a bar at the bottom. */
export function EvidenceScreen({ caseId }: { caseId: string }) {
  const e = useEvidence(caseId);
  const t = useT();
  const mobile = useDevice() === "mobile";
  const caseHref = `/cases/${caseId}`;

  const header = (
    <header className="flex shrink-0 flex-col gap-2.5 px-4 pt-3 pb-2 md:px-0 md:pt-6">
      <StepTopRow
        caseHref={caseHref}
        aside={
          // A phone has no room for Your case beside the proof: its line opens it.
          mobile ? (
            <div className="flex items-center gap-1">
              <CaseSheetButton caseId={caseId} onEvidence />
              <MainMenuButton />
            </div>
          ) : (
            <span className="text-[13.5px] font-medium text-ink-2 tabular-nums">{t("{count} added", { count: e.documents.length })}</span>
          )
        }
      />
      <h1 className="font-display text-[26px] leading-[1.15] tracking-[-0.02em] md:text-[30px]">{e.finished ? t("Your case is ready") : t("Add your proof")}</h1>
      {!e.finished && e.suggestions.length > 0 && (
        <p className="text-[14px] text-ink-2 tabular-nums">
          {t("{added} of {total} suggested added", { added: e.suggestions.filter((s) => s.state === "ADDED").length, total: e.suggestions.length })}
        </p>
      )}
    </header>
  );

  const body = e.finished ? <AllSet e={e} /> : <fieldset disabled={e.finishing} className="min-w-0"><Collect e={e} /></fieldset>;
  const bar = e.finished ? <AllSetActions e={e} caseHref={caseHref} /> : <CollectActions e={e} />;

  if (mobile) {
    return (
      <ChatScreen>
        {header}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <div className="px-4 py-4">{body}</div>
        </div>
        <ChatBar>{bar}</ChatBar>
      </ChatScreen>
    );
  }
  return (
    <StepPage header={header} bar={bar} rail={<CaseRail caseId={caseId} onEvidence />}>
      {body}
    </StepPage>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5">
      <h2 className="text-[15px] font-semibold text-ink">{title}</h2>
      {children}
    </section>
  );
}

/** Adding proof: the suggestions, + Add proof, and what's in the case. */
function PendingProof({ e, suggestionId }: { e: EvidenceController; suggestionId?: string }) {
  const t = useT();
  const rows = e.drafts.filter(draft => draft.suggestionId === (suggestionId ?? null));
  if (!rows.length) return null;
  return <ul className="flex flex-col gap-1" aria-label={t("Pending confirmation")}>
    {rows.map((draft) => <PendingItem key={draft.id} draft={draft} e={e} />)}
  </ul>;
}

function PendingItem({ draft, e }: { draft: EvidenceDraft; e: EvidenceController }) {
  const t = useT();
  const [text, setText] = useState("");
  const kr = useSite().code === "KR";
  const editing = e.noteEditor === draft.id;
  const ticked = e.reviewedDatesFor(draft);
  return <li className="flex min-w-0 flex-col gap-2 rounded-lg border border-line p-3 text-sm">
    <div className="flex items-center gap-2">
      <span className="min-w-0 flex-1 break-words">{draft.name} <span className="text-ink-2">· {t(labelOf(draft.name, draft.source))} · {t("Pending confirmation")}</span></span>
      <Button variant="quiet" size="sm" onClick={() => e.removeDraft(draft.id)} disabled={e.dropping || e.editingDraft || e.finishing || !e.online}>{t("Remove")}</Button>
    </div>
    {datesOf(draft).map((date) => <label key={`${date.date} ${date.purpose}`} className="flex items-start gap-2">
      <input type="checkbox" disabled={e.finishing || !e.online} checked={ticked.includes(date)}
        onChange={(ev) => e.chooseDate(draft.id, date, ev.target.checked)} />
      <span className="min-w-0 break-words">{t("Add {date} to the timeline", { date: date.date })}<br />
        <span className="text-ink-2">{date.purpose}</span>
      </span>
    </label>)}
    {draft.source === "FILE" && kindOf(draft.name) === PHOTO && (
      <div className="self-start">
        {kr ? <FilePicker accept=".pdf,.txt" onPick={files => e.upload(files)}>
          {open => <Button variant="soft" size="sm" className="h-auto! min-h-[38px] max-w-full whitespace-normal! py-2" disabled={!e.online} onClick={open}>{t("Choose a saved email (PDF or text)")}</Button>}
        </FilePicker> : <Button variant="soft" size="sm" disabled={!e.online} onClick={() => e.openEmail(null)}>{t("Find the original email")}</Button>}
      </div>
    )}
    {kr && <StagedOriginal caseId={e.caseId} id={draft.id} name={draft.name} />}
    {editing ? <>
      <label className="block">{t("Note about {name}", { name: draft.name })}
        <textarea className="block w-full rounded-lg border border-line-input px-3 py-2 text-base" autoFocus maxLength={500} value={text} onChange={(ev) => setText(ev.target.value)} />
      </label>
      {kr && <NoteDictation disabled={e.savingDraftNote || !e.online} onWords={words => setText(current => [current, words].filter(Boolean).join(" ").slice(0, 500))} />}
      <div className="flex gap-2">
        <Button variant="soft" size="sm" disabled={e.savingDraftNote || !e.online} onClick={() => e.saveDraftNote(draft.id, text)}>{t("Save note")}</Button>
        <Button variant="quiet" size="sm" disabled={e.savingDraftNote} onClick={() => e.editDraftNote(null)}>{t("Cancel")}</Button>
      </div>
      {e.draftNoteFailed && <p role="alert">{t("Could not save this note. Try again.")}</p>}
    </> : <>
      {draft.note && <p className="whitespace-pre-wrap break-words">{draft.note}</p>}
      <Button variant="quiet" size="sm" className="self-start" disabled={e.editingDraft || e.dropping || !e.online} onClick={() => { setText(draft.note ?? ""); e.editDraftNote(draft.id); }}>
        {draft.note ? t("Edit note") : t("Add a note")}
      </Button>
    </>}
  </li>;
}


function Collect({ e }: { e: EvidenceController }) {
  const t = useT();
  const kr = useSite().code === "KR";
  return (
    <div className="flex flex-col gap-6">
      <ResidentNumberWarning />
      <p className="flex items-center gap-2 text-[13.5px] text-ink-2">
        <Lock size={14} className="shrink-0" aria-hidden="true" />
        {kr ? t("Adding proof saves it to your case. When you request a consultation, you choose what the lawyer may see after approval.") : t("Adding proof saves it to your case.")}
      </p>
      {!e.online && (
        <p role="status" className="flex items-center gap-2 rounded-xl border border-warn-line bg-warn-bg px-3.5 py-2.5 text-[13.5px] text-warn-ink">
          <WifiOff size={16} className="shrink-0" aria-hidden="true" />
          {t("You’re offline. You can add proof when you’re back online.")}
        </p>
      )}

      <Section title={t("Suggested for your case")}>
        {e.evidence.isPending ? (
          <p role="status" className="flex items-center gap-2.5 text-[14px] text-ink-2">
            <Loader2 size={16} className="text-gold motion-safe:animate-spin" aria-hidden="true" />
            {t("Finding what would help your case…")}
          </p>
        ) : e.evidence.isError && !e.evidence.data ? (
          // A refresh that fails keeps the list already shown; only a list never had shows the error.
          <div className="flex flex-wrap items-center gap-3 text-[14px] text-ink-2">
            <span role="alert">{t(evidenceErrorMessage(e.evidence.error))}</span>
            <Button variant="soft" size="sm" onClick={() => void e.evidence.refetch()} disabled={e.evidence.isFetching}>
              {t("Try again")}
            </Button>
          </div>
        ) : (
          <ul className="flex flex-col divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
            {e.suggestions.map((s) => (
              <SuggestionCard key={s.id} s={s} e={e} />
            ))}
          </ul>
        )}
      </Section>

      <StoryUploadStatus caseId={e.caseId} pendingOnly />
      <Section title={t("Add other proof")}>
        <AddProof e={e} />
        <PendingProof e={e} />
      </Section>

      <HeldEvidencePanel caseId={e.caseId} documents={e.documents} />

      {e.memoFor !== undefined && <MemoRecorder onAdd={e.addMemo} onClose={e.closeMemo} adding={e.addingMemo} />}
      {e.emailFor !== undefined && <GmailImportModal caseId={e.caseId} open onClose={e.closeEmail} onStage={e.stageEmail} suggestionId={e.emailFor ?? undefined} />}

      {e.draftError && <p role="alert">{e.draftError} <Button variant="quiet" size="sm" onClick={() => void e.reloadDrafts()}>{t("Try again")}</Button></p>}
      {(e.rejected.length > 0 || e.error) && (
        <div role="alert" className="flex flex-col gap-1 text-[13.5px] text-error">
          {e.rejected.map((r) => (
            <p key={r}>{r}</p>
          ))}
          {e.error && <p>{e.error}</p>}
        </div>
      )}

      {(e.uploading.length > 0 || e.failed.length > 0) && (
        <Section title={t("Uploads")}>
          <ul className="flex flex-col divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
            {e.uploading.map((u, i) => (
              <li key={`up-${u.name}-${i}`} className="flex items-center gap-3 px-4 py-3 text-[14px]">
                <Loader2 size={16} className="shrink-0 text-gold motion-safe:animate-spin" aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate">{u.name}</span>
                <span className="text-[12.5px] text-ink-2">{t("Uploading…")}</span>
              </li>
            ))}
            {e.failed.map((f, i) => (
              <li key={`failed-${f.file.name}-${i}`} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 bg-error-bg px-4 py-3 text-[14px]">
                <span className="min-w-0 flex-1 truncate font-medium">{f.file.name}</span>
                <span className="text-[12.5px] text-error-ink">{t("Didn’t upload.")}</span>
                <Button variant="soft" size="sm" onClick={() => e.retry(f)} disabled={!e.online}>
                  {t("Try again")}
                </Button>
                <Button variant="quiet" size="sm" onClick={() => e.forget(f)}>
                  {t("Remove")}
                </Button>
              </li>
            ))}
          </ul>
        </Section>
      )}
      {e.documents.length > 0 && (
        <Section title={t("In your case")}>
          <ul className="flex flex-col divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
            {e.documents.map((d) => (
              <DocumentRow key={d.id} doc={d} e={e} />
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}

const SOURCE_ICON = { photos: ImageIcon, files: FileText, email: Mail, memo: Mic } as const;

/** Photos and videos the API takes, from a phone's library or a computer's files. */
const MEDIA_ACCEPT = ".jpg,.jpeg,.png,.webp,.heic,.mp4,.webm";

/**
 * Every way to add proof that isn't on the suggested list: listed as it is on a desktop, behind
 * "+ Add proof" and its sheet on a phone. The file inputs stay mounted outside the sheet, so a
 * file picked after it closes still arrives.
 */
function AddProof({ e }: { e: EvidenceController }) {
  const t = useT();
  const mobile = useDevice() === "mobile";
  const kr = useSite().code === "KR";
  const [open, setOpen] = useState(false);
  const pick = (files: File[]) => e.upload(files);
  return (
    <FilePicker accept={MEDIA_ACCEPT} onPick={pick}>
      {(openMedia) => (
        <FilePicker accept=".jpg,.jpeg,.png,.webp,.heic" capture="environment" multiple={false} onPick={pick}>
          {(openCamera) => (
            <FilePicker onPick={pick}>
              {(openFiles) => {
                const ways = [
                  { key: "media", Icon: ImageIcon, label: t("Photos & videos"), run: openMedia },
                  ...(mobile ? [{ key: "camera", Icon: Camera, label: t("Take a photo"), run: openCamera }] : []),
                  { key: "files", Icon: FileText, label: t("Files"), run: openFiles },
                  { key: "memo", Icon: Mic, label: t("Voice memo"), run: () => e.openMemo(null) },
                  ...(kr ? [] : [{ key: "email", Icon: Mail, label: t("Emails from Gmail"), run: () => e.openEmail(null) }]),
                ];
                const list = (
                  <ul className={cn("flex flex-col", !mobile && "divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface")}>
                    {ways.map(({ key, Icon, label, run }) => (
                      <li key={key}>
                        <button
                          type="button"
                          onClick={() => {
                            setOpen(false);
                            run();
                          }}
                          className="flex min-h-12 w-full items-center gap-3 px-4 py-2.5 text-left text-[15px] font-medium text-ink transition-colors hover:bg-subtle"
                        >
                          <Icon size={18} className="shrink-0 text-gold" aria-hidden="true" />
                          {label}
                        </button>
                      </li>
                    ))}
                  </ul>
                );
                if (!mobile) return list;
                return (
                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => setOpen((was) => !was)}
                      disabled={!e.online}
                      aria-haspopup="dialog"
                      className="flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-line-input bg-surface px-4 text-[15px] font-medium text-ink transition-colors hover:border-line-hover disabled:opacity-40"
                    >
                      <Plus size={18} aria-hidden="true" />
                      {t("Add proof")}
                    </button>
                    <BottomSheet open={open} onClose={() => setOpen(false)} title={t("Add proof")}>
                      <div className="pb-2">{list}</div>
                    </BottomSheet>
                  </div>
                );
              }}
            </FilePicker>
          )}
        </FilePicker>
      )}
    </FilePicker>
  );
}

function SuggestionCard({ s, e }: { s: EvidenceSuggestion; e: EvidenceController }) {
  const t = useT();
  const canSearchEmail = useSite().code !== "KR";
  const Icon = SOURCE_ICON[s.source];
  const filled = e.documents.filter(d => d.id === s.documentId || d.evidenceSuggestionId === s.id);
  return (
    <li className={cn("flex flex-col gap-2 px-4 py-3.5", s.state === "DISMISSED" && "bg-subtle opacity-75")}>
      <div className="flex items-start gap-2.5">
        <Icon size={17} className="mt-0.5 shrink-0 text-gold" aria-hidden="true" />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className={cn("text-[15px] font-semibold leading-snug", s.state === "DISMISSED" && "text-ink-2")}>{s.title}</p>
          {s.why && s.state !== "DISMISSED" && <p className="text-[13.5px] leading-[1.45] text-ink-2">{s.why}</p>}
        </div>
        {s.state === "ADDED" && (
          <span className="flex shrink-0 items-center gap-1 rounded-full bg-success-bg px-2 py-0.5 text-[12px] font-semibold text-success-ink">
            <Check size={12} aria-hidden="true" />
            {t("Added")}
          </span>
        )}
      </div>
      {s.state === "ADDED" && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pl-7 text-[13px]">
          {filled.map(doc => <span key={doc.id} className="flex items-center gap-2">
            <span className="text-ink-2">{doc.name}</span>
            <Button variant="quiet" size="sm" onClick={() => e.remove(doc.id)} disabled={e.removing || !e.online}>{t("Remove")}</Button>
          </span>)}
          {s.source === "email" && canSearchEmail && <Button variant="quiet" size="sm" onClick={() => e.openEmail(s.id)} disabled={!e.online}>{t(SOURCE_ACTION.email)}</Button>}
          <FilePicker accept={SOURCE_ACCEPT[s.source]} onPick={(files) => e.upload(files, s.id)}>
            {(open) => (
              <Button variant="quiet" size="sm" className="min-h-11" onClick={open} disabled={!e.online}>
                {t("Add more")}
              </Button>
            )}
          </FilePicker>

        </div>
      )}
      {s.state === "OPEN" && (
        <div className="flex flex-wrap items-center gap-2 pl-7">
          {(s.source === "email" && canSearchEmail) || s.source === "memo" ? (
            <>
              {/* Emails come from Gmail and memos are recorded here; a screenshot or a recording on
                  the device is always a way too. */}
              <Button variant="soft" size="sm" onClick={() => (s.source === "email" ? e.openEmail(s.id) : e.openMemo(s.id))} disabled={!e.online}>
                {t(SOURCE_ACTION[s.source])}
              </Button>
              <FilePicker accept={SOURCE_ACCEPT[s.source]} onPick={(files) => e.upload(files, s.id)}>
                {(open) => (
                  <Button variant="quiet" size="sm" onClick={open} disabled={!e.online}>
                    {t("Add a file instead")}
                  </Button>
                )}
              </FilePicker>
            </>
          ) : (
            <FilePicker accept={s.source === "email" ? ".pdf,.txt" : SOURCE_ACCEPT[s.source]} onPick={(files) => e.upload(files, s.id)}>
              {(open) => (
                <Button variant="soft" size="sm" onClick={open} disabled={!e.online}>
                  {s.source === "email" ? t("Choose a saved email (PDF or text)") : t(SOURCE_ACTION[s.source])}
                </Button>
              )}
            </FilePicker>
          )}
          <Button variant="quiet" size="sm" onClick={() => e.setDismissed(s.id, true)}
            disabled={e.dismissing || e.loadingDrafts || e.drafts.some(d => d.suggestionId === s.id) || e.uploading.some(u => u.suggestionId === s.id)}>
            {t("I don’t have this")}
          </Button>
        </div>
      )}
      <PendingProof e={e} suggestionId={s.id} />
      {s.state === "DISMISSED" && (
        <div className="flex flex-wrap items-center gap-2 pl-7 text-[13px] text-ink-2">
          <span>{t("You don’t have this. Your lawyer can ask about it.")}</span>
          <Button variant="quiet" size="sm" onClick={() => e.setDismissed(s.id, false)} disabled={e.dismissing}>
            {t("Undo")}
          </Button>
        </div>
      )}
    </li>
  );
}

const PHOTO = msg("Photo");
const RECORDING = msg("Recording");
const KIND_OF: Record<string, string> = { pdf: msg("PDF"), jpg: PHOTO, jpeg: PHOTO, png: PHOTO, webp: PHOTO, heic: PHOTO, mp3: RECORDING, m4a: RECORDING, wav: RECORDING, webm: RECORDING, mp4: msg("Video") };
const kindOf = (name: string) => KIND_OF[name.split(".").pop()?.toLowerCase() ?? ""] ?? msg("Document");
/** What a file is called, waiting or in the case: an email by where it came from, the rest by type. */
const labelOf = (name: string, source?: "FILE" | "GMAIL" | null) => (source === "GMAIL" ? msg("Email") : kindOf(name));

function DocIcon({ name }: { name: string }) {
  const kind = kindOf(name);
  const Icon = kind === PHOTO || kind === "Video" ? ImageIcon : kind === RECORDING ? Mic : FileText;
  return <Icon size={16} className="shrink-0 text-ink-2" aria-hidden="true" />;
}

/** One document in the case: what it is, its note (drafted, the client's, or none yet), and changing
 * or removing it. */
function DocumentRow({ doc, e }: { doc: CaseDocument; e: EvidenceController }) {
  const t = useT();
  const kr = useSite().code === "KR";
  const status = e.noteStatus(doc);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [removing, setRemoving] = useState(false);
  const startEditing = () => {
    setDraft(doc.note ?? "");
    setEditing(true);
  };

  return (
    <li className="flex flex-col gap-2 px-4 py-3">
      <div className="flex items-center gap-3">
        <DocIcon name={doc.name} />
        <span className="min-w-0 flex-1 truncate text-[14px] font-medium">{doc.name}</span>
        <span className="shrink-0 text-[12px] text-ink-2">{t(labelOf(doc.name, doc.evidenceSource))}</span>
      </div>

      {kr ? <EvidenceNoteReview caseId={e.caseId} document={doc} /> : editing ? (
        <div className="flex flex-col gap-2">
          <label htmlFor={`note-${doc.id}`} className="sr-only">
            {t("Note about {name}", { name: doc.name })}
          </label>
          <textarea
            id={`note-${doc.id}`}
            value={draft}
            onChange={(ev) => setDraft(ev.target.value)}
            rows={3}
            maxLength={500}
            autoFocus
            placeholder={t("What is it, and what does it show?")}
            className="w-full resize-y rounded-xl border border-line-input bg-surface px-3 py-2.5 text-base leading-normal outline-none focus:border-line-hover"
          />
          <div className="flex gap-2">
            <Button variant="primary" size="sm" onClick={() => e.saveNote(doc.id, draft, () => setEditing(false))} disabled={e.savingNote || !e.online}>
              {t("Save note")}
            </Button>
            <Button variant="quiet" size="sm" onClick={() => setEditing(false)}>
              {t("Cancel")}
            </Button>
          </div>
        </div>
      ) : status === "reading" || status === "drafting" ? (
        <p role="status" className="flex items-center gap-2 text-[13px] text-ink-2">
          <Loader2 size={14} className="text-gold motion-safe:animate-spin" aria-hidden="true" />
          {status === "reading" ? t("Reading it…") : t("Writing a note about it…")}
        </p>
      ) : status === "note" ? (
        <div className="flex flex-col gap-1">
          <p className="text-[14px] leading-normal text-ink">{doc.note}</p>
          <div className="flex flex-wrap items-center gap-x-3 text-[12.5px] text-ink-2">
            {doc.noteBy === "AI" && (
              <span className="flex items-center gap-1">
                <Sparkles size={12} className="text-gold" aria-hidden="true" />
                {t("Drafted by AI. Edit anything.")}
              </span>
            )}
            <button type="button" onClick={startEditing} className="min-h-9 font-medium underline underline-offset-4 hover:text-ink">
              {t("Edit note")}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-x-3 text-[13px] text-ink-2">
          {status === "failed" && (
            <span className="flex items-center gap-1.5 text-error">
              <FailedIcon d={doc} decorative />
              {t(failureMessage(doc))} {t("It won't be sent to your lawyer.")}
            </span>
          )}
          <button type="button" onClick={startEditing} className="min-h-9 font-medium underline underline-offset-4 hover:text-ink">
            {t("Add a note")}
          </button>
        </div>
      )}

      {!editing && (
        <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
          {removing ? (
            <>
              <span className="text-ink-2">{t("Remove this from your case?")}</span>
              <Button variant="soft" size="sm" onClick={() => e.remove(doc.id)} disabled={e.removing}>
                {t("Remove")}
              </Button>
              <Button variant="quiet" size="sm" onClick={() => setRemoving(false)}>
                {t("Keep it")}
              </Button>
            </>
          ) : (
            <button type="button" onClick={() => setRemoving(true)} className="min-h-9 text-ink-2 underline underline-offset-4 hover:text-ink">
              {t("Remove")}
            </button>
          )}
        </div>
      )}
    </li>
  );
}

/** The bar under the proof. One main button: Skip while nothing is added, then Done (or Add N, or
 * Continue), with Skip shrunk to a text link beside it, so a phone's bar stays one button high (#412). */
function CollectActions({ e }: { e: EvidenceController }) {
  const t = useT();
  const mobile = useDevice() === "mobile";
  const added = e.documents.length;
  const allDismissed = e.suggestions.length > 0 && e.suggestions.every((s) => s.state === "DISMISSED");
  const label = "!normal-case !text-[15px] !tracking-normal";
  const hasProof = added > 0 || allDismissed || e.drafts.length > 0;
  const skipDisabled = e.finishing || e.editingDraft || e.savingDraftNote || e.dropping || e.uploading.length > 0;
  if (!hasProof) {
    return (
      <Button variant="soft" size="lg" className={cn(label, mobile && "w-full")} disabled={skipDisabled} onClick={e.skip}>
        {t("Skip proof for now")}
      </Button>
    );
  }
  return <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
    {/* A phone keeps the bar one button high, so the note is a desktop line only. */}
    {e.drafts.length > 0 && !mobile && <p className="w-full text-sm text-ink-2">{t("If you skip, the selected items stay here for review.")}</p>}
    <Button
      variant="primary"
      size="lg"
      className={cn(label, mobile && "min-w-0 flex-1")}
      onClick={e.finish}
      disabled={e.finishing || e.editingDraft || e.savingDraftNote || e.loadingDrafts || e.dropping || e.uploading.length > 0 || e.failed.length > 0 || !e.online}
      aria-busy={e.finishing}
    >
      {e.finishing && <Loader2 size={16} className="motion-safe:animate-spin" aria-hidden="true" />}
      {e.drafts.length ? t("Add {count} to my case", { count: e.drafts.length }) : added ? t("Done · {count} added", { count: added }) : t("Continue")}
    </Button>
    <button
      type="button"
      onClick={e.skip}
      disabled={skipDisabled}
      title={e.drafts.length > 0 ? t("If you skip, the selected items stay here for review.") : undefined}
      className="min-h-11 shrink-0 px-1 text-[14px] font-medium text-ink-2 underline underline-offset-4 hover:text-ink disabled:pointer-events-none disabled:opacity-50"
    >
      {t("Skip")}
    </button>
  </div>;
}

/** "Your case is ready": what the case has, from what's already known. */
function AllSet({ e }: { e: EvidenceController }) {
  const t = useT();
  const rows = checklistOf({ questions: e.questions, documents: e.documents.length, evidence: e.evidence.data });
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="flex size-12 shrink-0 items-center justify-center rounded-full bg-success-bg text-success">
          <Check size={26} strokeWidth={2.4} />
        </span>
        <p className="text-[15px] leading-[1.55] text-ink-2">{t("Here’s what your case has. You can add more any time.")}</p>
      </div>
      <HeldEvidencePanel caseId={e.caseId} documents={e.documents} />
      <ul className="flex flex-col divide-y divide-line rounded-2xl border border-line bg-surface">
        {rows.map((r) => (
          <li key={r.label} className="flex items-center justify-between gap-3 px-4 py-3 text-[14.5px]">
            <span>{t(r.label)}</span>
            <span className={cn("flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[12.5px] font-semibold", r.tone === "ok" ? "bg-success-bg text-success-ink" : "bg-subtle text-ink-2")}>
              {r.tone === "ok" && <Check size={12} aria-hidden="true" />}
              {t(r.value, r.vars)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function AllSetActions({ e, caseHref }: { e: EvidenceController; caseHref: string }) {
  const t = useT();
  const canRequest = useSite().clientRequests === "open";
  const mobile = useDevice() === "mobile";
  return (
    <div className="flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center">
      <Link href={`${caseHref}?tab=overview`} className={buttonClass("primary", "lg", mobile ? "w-full" : undefined)}>
        {t("Open my case")}
      </Link>
      {canRequest && <Link href={directoryHref(e.caseId)} className={buttonClass("soft", "lg", mobile ? "w-full" : undefined)}>{t("Request a lawyer")}</Link>}
      <Button variant="quiet" size="lg" className={cn(mobile && "w-full")} onClick={e.addMore}>
        {t("Add more evidence")}
      </Button>
      <Link href="/cases" className={buttonClass("quiet", "lg", mobile ? "w-full" : undefined)}>
        {t("Go to my cases")}
      </Link>
    </div>
  );
}
