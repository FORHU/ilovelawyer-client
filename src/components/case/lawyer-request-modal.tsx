"use client";

import { useState } from "react";
import { ApiError } from "@/lib/api/fetch";
import { Button } from "@/components/ui/button";
import { ErrorBox } from "@/components/ui/banner";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/lib/cn";
import { firstName } from "@/lib/format";
import { useLawyerQuery } from "@/lib/lawyers/marketplace";
import { useChosenLawyer } from "@/lib/lawyers/chosen-lawyer";
import { toast } from "@/lib/toast";
import {
  LAWYER_NOTE_MAX_LENGTH,
  useConsentQuery,
  useConsultationPreview,
  useCreateLawyerRequestMutation,
  useLawyerRequestForm,
  type RequestedLawyer,
} from "@/lib/lawyer-requests/api";

import { ChooseLawyerLink } from "@/components/lawyers/choose-lawyer-link";
import { useSite } from "@/components/site/site-provider";
import { useT } from "@/components/site/language-provider";
import { useOpenDocument } from "./document-row";
/** The request form: a note for the lawyer, then the consent (the anonymised summary, names only
 * for the conflict check, the lawyer keeping a copy) and the referral-fee disclosure, which the
 * client must agree to. Sending creates the request (POST /api/client/lawyer-requests). Mounted
 * once in the app shell; opened with useLawyerRequestForm.getState().openFor(caseId), or
 * openFor(caseId, lawyer) to ask one lawyer by name first (Find a lawyer), with its own consent. */
export function LawyerRequestModal() {
  const caseId = useLawyerRequestForm((s) => s.caseId);
  const lawyer = useLawyerRequestForm((s) => s.lawyer);
  const t = useT();
  const close = useLawyerRequestForm((s) => s.close);
  if (!caseId) return null;
  if (!lawyer) {
    return <Modal open onClose={close} title={t("Choose a lawyer for this consultation")}>
      <ChooseLawyerLink caseId={caseId} onChoose={close} />
    </Modal>;
  }
  // Keyed by case and lawyer, so each opening starts with an empty form.
  return <RequestForm key={`${caseId}:${lawyer.id}`} caseId={caseId} lawyer={lawyer} />;
}

function RequestForm({ caseId, lawyer }: { caseId: string; lawyer: RequestedLawyer }) {
  const t = useT();
  const close = useLawyerRequestForm((s) => s.close);
  const site = useSite().code;
  const kr = site === "KR";
  const selective = kr || site === "UK";
  const consent = useConsentQuery(true, true, selective);
  const preview = useConsultationPreview(caseId, selective);
  const [fileIds, setFileIds] = useState<string[]>([]);
  const [shareConversation, setShareConversation] = useState(false);
  const availableFiles = preview.data?.documents ?? [];
  const filePreview = useOpenDocument(caseId, availableFiles);
  const selectedFileCount = availableFiles.filter((file) => fileIds.includes(file.id)).length;
  const allFilesSelected = availableFiles.length > 0 && selectedFileCount === availableFiles.length;
  const someFilesSelected = selectedFileCount > 0 && !allFilesSelected;
  const previewReady = !selective || (!!preview.data?.summaryVersion && typeof preview.data.summary === "string" && (!kr || (typeof preview.data.requestSummary === "string" && Array.isArray(preview.data.caseAreas))) && Array.isArray(preview.data.documents) && !preview.isError && !preview.isFetching);
  const name = firstName(lawyer.name) ?? lawyer.name;
  const create = useCreateLawyerRequestMutation(caseId);
  const [note, setNote] = useState("");
  const [agreedVersion, setAgreedVersion] = useState<string | null>(null);
  const wording = kr && consent.data?.workflow !== "KR_DIRECT" ? undefined : consent.data;
  const profile = useLawyerQuery(kr ? lawyer?.id ?? "" : "");
  const [choices, setChoices] = useState<Record<string, boolean>>({});
  const [names, setNames] = useState("");
  const conflictNamesField = (
    <label className="grid min-w-0 gap-2">
      <span>{t("Names for the conflict check (optional, one per line)")}</span>
      <textarea
        className="w-full min-w-0 rounded-input border border-line-input bg-surface p-3 outline-none focus:border-ink-2"
        value={names}
        maxLength={2400}
        rows={3}
        onChange={(event) => setNames(event.target.value)}
      />
    </label>
  );
  const permissions = wording?.permissions ?? [];
  const agreementKey = `${wording?.version}:${preview.data?.summaryVersion ?? ""}`;
  const keyFor = (purpose: string) => `${agreementKey}:${wording?.sharingVersion}:${purpose}`;
  const agreed = kr ? Boolean(profile.data?.id === lawyer?.id && profile.data?.registrationNumber && wording?.sharingVersion && permissions.length && permissions.every((p) => choices[keyFor(p.purpose)])) : !!wording && agreementKey === agreedVersion;
  const [error, setError] = useState("");

  const submit = () => {
    if (!wording || !agreed || !previewReady || create.isPending) return;
    setError("");
    create.mutate(
      { note: note.trim(), consentVersion: wording.version,
        ...(selective && preview.data ? {
          summaryVersion: preview.data.summaryVersion,
          sharedDocumentIds: availableFiles.filter((f) => fileIds.includes(f.id)).map((f) => f.id),
          shareConversation,
          ...(site === "UK" ? { conflictNames: names.split("\n").map((n) => n.trim()).filter(Boolean) } : {}),
        } : {}),
        ...(kr && wording.sharingVersion ? { sharing: { version: wording.sharingVersion, purposes: permissions.map((p) => p.purpose), names: names.split("\n").map((n) => n.trim()).filter(Boolean) } } : {}), lawyerId: lawyer.id },
      {
        onSuccess: () => {
          close();
          // Sent: a lawyer chosen first for this case has had their turn, by name or not.
          useChosenLawyer.getState().forget(caseId);
          toast.success(t("Request sent to {name}", { name: lawyer.name }), {
            description: t("Follow the consultation request in your case."),
            link: { href: `/cases/${caseId}?tab=lawyer`, label: t("Go to my case") },
          });
        },
        onError: (err) => {
          if (err instanceof ApiError && err.code === "SUMMARY_CHANGED") {
            setAgreedVersion(null);
            setChoices({});
            void preview.refetch();
            setError(t("The case summary changed. Review it before sending."));
            return;
          }
          if (err instanceof ApiError && err.code === "CONSENT_VERSION_STALE") {
            // The wording changed while the form was open: show the new text and ask again.
            setAgreedVersion(null);
            setChoices({});
            void consent.refetch();
            setError(t("The consent wording has just been updated. Please read it again."));
            return;
          }
          // Asked by name: the API checks the lawyer again on send, which can say no even when the
          // case looked like a fit here (its type of issue was still being worked out).
          if (err instanceof ApiError && err.code === "LAWYER_NOT_A_MATCH") {
            if (kr) { setError("이 변호사는 해당 분야의 상담을 받지 않습니다. 다른 변호사를 선택해 주세요."); return; }
            setError(t("{name} doesn't take cases like this one. Choose another lawyer from the directory.", { name }));
            return;
          }
          if (err instanceof ApiError && err.code === "LAWYER_NOT_AVAILABLE") {
            setError(t("{name} isn’t taking new requests right now", { name }));
            return;
          }
          setError(err instanceof Error ? err.message : t("Couldn't send your request. Try again."));
        },
      },
    );
  };

  const form = (
    <Modal
      open
      onClose={close}
      locked={create.isPending}
      suspended={!!filePreview.modal}
      // Wide enough that the note, the consent and the button fit on screen without scrolling.
      size="lg"
      title={t("Request {name}", { name: lawyer.name })}
      subtitle={t("Only {name} will receive this consultation request.", { name: lawyer.name })}
    >
      {!kr && <div className="flex flex-col gap-1.5">
        <label htmlFor="lawyer-note" className="text-xs font-semibold text-ink-2">
          {name ? t("Note to {name} (optional)", { name }) : t("Note to the lawyer (optional)")}
        </label>
        <textarea
          id="lawyer-note"
          value={note}
          maxLength={LAWYER_NOTE_MAX_LENGTH}
          rows={4}
          placeholder={t("Anything a lawyer should know first. For example, you'd prefer a fixed fee, or there's a deadline coming up.")}
          onChange={(e) => setNote(e.target.value)}
          className="w-full resize-none rounded-input border border-line-input bg-surface px-[14px] py-3 text-[15px] leading-[1.5] text-ink outline-none transition-colors focus:border-ink-2"
        />
        {site === "UK" && <p className="text-xs text-ink-2">{t("Your chosen lawyer receives this note after approval.")}</p>}
        <div className="text-right text-xs text-muted">
          {note.length}/{LAWYER_NOTE_MAX_LENGTH}
        </div>
      </div>}

      {selective && <section className="grid gap-3" aria-label={t("Review what you’re sharing")}>
        <h3 className="font-semibold">{kr ? t("What the lawyer sees when you send") : t("Case summary · Shared when you send")}</h3>
        {preview.isFetching && <p role="status">{t("Loading case summary…")}</p>}
        {preview.isError && <button type="button" onClick={() => void preview.refetch()}>{t("Could not load the preview. Try again.")}</button>}
        {preview.data && <>
          {kr && <>
            <p className="whitespace-pre-wrap break-words">{preview.data.requestSummary}</p>
            {!!preview.data.caseAreas?.length && <ul className="list-disc pl-5">
              {preview.data.caseAreas.map((area) => <li key={area}>{area}</li>)}
            </ul>}
            <h3 className="font-semibold">{t("Case summary available after you approve")}</h3>
          </>}
          <p className="whitespace-pre-wrap break-words rounded-input border border-line p-3">{preview.data.summary || t("No case summary available.")}</p>
          <fieldset className="grid min-w-0 gap-2">
            <legend className="mb-2 font-semibold">{t("Files · Available after approval")}</legend>
            {availableFiles.length === 0 && <p>{t("No files available to share.")}</p>}
            {availableFiles.length > 0 && (
              <label className="flex items-start gap-2 font-medium">
                <input
                  type="checkbox"
                  className="mt-1 shrink-0"
                  checked={allFilesSelected}
                  ref={(input) => {
                    if (input) input.indeterminate = someFilesSelected;
                  }}
                  onChange={(event) => setFileIds(event.target.checked ? availableFiles.map((file) => file.id) : [])}
                />
                {t("Select all files")}
              </label>
            )}
            {availableFiles.map((file) => (
              <div key={file.id} className="grid gap-1">
                <div className="flex min-w-0 items-center justify-between gap-3">
                  <label className="flex min-w-0 flex-1 items-start gap-2">
                    <input type="checkbox" className="mt-1 shrink-0" checked={fileIds.includes(file.id)} onChange={(event) => {
                      const checked = event.target.checked;
                      setFileIds((ids) => checked ? [...ids, file.id] : ids.filter((id) => id !== file.id));
                    }} />
                    <span className="min-w-0 [overflow-wrap:anywhere]">{file.name}</span>
                  </label>
                  <button
                    type="button"
                    aria-label={t("Preview {name}", { name: file.name })}
                    aria-busy={filePreview.openingId === file.id}
                    className="min-h-11 shrink-0 px-2 text-sm font-semibold underline underline-offset-2"
                    onClick={(event) => {
                      event.currentTarget.focus();
                      filePreview.open(file.id);
                    }}
                  >
                    {filePreview.openingId === file.id ? t("Opening…") : t("Preview")}
                  </button>
                </div>
                {filePreview.errorFor(file.id) && <p role="alert">{filePreview.errorFor(file.id)}</p>}
              </div>
            ))}
          </fieldset>
          <label className="flex items-start gap-2"><input type="checkbox" checked={shareConversation}
            onChange={(e) => setShareConversation(e.target.checked)} />{t("Include my conversation with the AI after approval")}</label>
          {site === "UK" && conflictNamesField}
        </>}
      </section>}

      {(consent.error || (consent.data && !wording)) && (
        <div className="flex flex-col gap-2">
          <ErrorBox message={t("Couldn't load the consent wording.")} />
          <Button variant="outline" size="sm" onClick={() => void consent.refetch()}>
            {t("Try again")}
          </Button>
        </div>
      )}

      {wording && (
        <div className="flex flex-col gap-3 rounded-input border border-line bg-subtle px-4 py-[14px] text-[13px] leading-[1.6] text-ink-2">
          {kr && <strong>{t("Recipient: {name}", { name: lawyer.name })}</strong>}
          <div className="whitespace-pre-line">{wording.consentText}</div>
          {wording.referralDisclosure && <div className="border-t border-line pt-3 font-medium text-ink">{wording.referralDisclosure}</div>}
        </div>
      )}

      {kr ? <fieldset className="grid min-w-0 gap-3">
        <legend>{lawyer?.name} · {profile.data?.firmName ?? "개인 사무소"} · 등록번호 {profile.data?.registrationNumber ?? "확인 중"}</legend>
        {conflictNamesField}
        {permissions.map(({ purpose, text }) => <label key={keyFor(purpose)} className="flex gap-2"><input type="checkbox" checked={!!choices[keyFor(purpose)]} onChange={(e) => setChoices({ ...choices, [keyFor(purpose)]: e.target.checked })} />{lawyer?.name} 변호사에게 {text}</label>)}
      </fieldset> : <button
        type="button"
        role="checkbox"
        aria-checked={agreed}
        disabled={!wording}
        onClick={() => setAgreedVersion(agreed ? null : agreementKey)}
        className="group flex cursor-pointer items-start gap-2.5 border-0 bg-transparent p-0 text-left disabled:cursor-default disabled:opacity-60"
      >
        <span className={cn("relative mt-0.5 size-4 shrink-0 border-2 bg-surface transition-colors", agreed ? "border-ink" : "border-line group-hover:border-gold")}>
          {agreed && <span className="absolute inset-0.5 bg-ink" />}
        </span>
        <span className="text-[13px] text-ink">{t("I agree to share my case this way.")}</span>
      </button>}

      {error && <ErrorBox message={error} />}

      <Button size="xl" className="w-full disabled:!opacity-60" disabled={!agreed || !wording || !previewReady || create.isPending} onClick={submit}>
        {create.isPending ? t("Sending…") : error && error !== t("The consent wording has just been updated. Please read it again.") ? t("Try again") : t("Send request")}
      </Button>
    </Modal>
  );
  return <>{form}{filePreview.modal}</>;
}
