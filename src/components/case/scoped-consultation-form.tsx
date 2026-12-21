"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/components/site/language-provider";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { checkboxClass } from "@/components/ui/input";
import { ApiError } from "@/lib/api/fetch";
import {
  issueConsentScope, useApprovalConsents, useConsentQuery, useConsultationPreview, useCreateLawyerRequestMutation,
  type ConsultationScope, type CreateRequestInput, type LawyerRequest, type Permission,
  type RenewalInput, type RequestedLawyer, type ScopeInput,
} from "@/lib/lawyer-requests/api";
import { ambiguousConsent, matchesSelection, scopedWording, staleConsent } from "@/lib/lawyer-requests/scoped-consent";
import { useChosenLawyer } from "@/lib/lawyers/chosen-lawyer";
import { useLawyerQuery } from "@/lib/lawyers/marketplace";
import { toast } from "@/lib/toast";
import { excludedToNotify, useExcludedDocumentsToast } from "@/lib/lawyer-requests/excluded-documents";
import { ConsultationPicker } from "./consultation-picker";

type Intent = { kind: "create"; body: CreateRequestInput & { idempotencyKey: string } }
  | { kind: "renew"; body: RenewalInput & { id: string } };
type Wording = NonNullable<ReturnType<typeof scopedWording>>;
type Review = { input: ScopeInput; wording: Wording; token: string };
type RenewalContext = {
  id: string;
  state: NonNullable<LawyerRequest["approvalConsentState"]>;
  refresh: () => Promise<unknown>;
  // Refreshing the request can remount the form with a new consent generation.
  message: string;
  setMessage: (message: string) => void;
  onSaved: () => void;
};

export function ScopedConsultationForm({ caseId, lawyer, onClose, onAttempt, renewal }: {
  caseId: string; lawyer: RequestedLawyer; onClose: () => void; onAttempt?: () => void; renewal?: RenewalContext;
}) {
  const t = useT();
  const consent = useConsentQuery(true, true, true, renewal?.id);
  const preview = useConsultationPreview(caseId, true);
  const profile = useLawyerQuery(lawyer.id);
  const create = useCreateLawyerRequestMutation(caseId);
  const renew = useApprovalConsents(caseId);
  const [fileIds, setFileIds] = useState<string[]>(renewal?.state.sharedDocumentIds ?? []);
  const [shareConversation, setShareConversation] = useState(renewal?.state.shareConversation ?? false);
  const [names, setNames] = useState("");
  const [revision, setRevision] = useState(0);
  const [createMessage, setCreateMessage] = useState("");
  const message = renewal?.message ?? createMessage;
  const setMessage = renewal?.setMessage ?? setCreateMessage;
  const [retry, setRetry] = useState<Intent | null>(null);
  const sending = useRef(false);
  const pending = create.isPending || renew.isPending;
  const wording = scopedWording(consent.data);
  const available = preview.data;
  const ready = !consent.isFetching && !consent.isError && !preview.isError && !preview.isFetching &&
    available?.summaryVersion && typeof available.requestSummary === "string" &&
    Array.isArray(available.caseAreas) && Array.isArray(available.documents) &&
    profile.data?.id === lawyer.id && !!profile.data.registrationNumber;
  useExcludedDocumentsToast(t, caseId, available && excludedToNotify(available.excludedDocuments ?? [], fileIds), onClose);
  const missing = fileIds.some((id) => !available?.documents?.some((file) => file.id === id));
  const input: ScopeInput | undefined = wording && ready && !missing ? {
    lawyerId: lawyer.id, summaryVersion: available.summaryVersion, sharedDocumentIds: fileIds,
    shareConversation, consentVersion: wording.consentVersion, sharingVersion: wording.sharingVersion,
    ...(renewal && { requestId: renewal.id }),
  } : undefined;

  function refreshReview() {
    setRevision((n) => n + 1);
    void consent.refetch();
    void preview.refetch();
    void profile.refetch();
    void renewal?.refresh();
  }

  async function send(intent: Intent) {
    if (sending.current) return;
    sending.current = true;
    onAttempt?.();
    setMessage("");
    try {
      if (intent.kind === "renew") {
        await renew.mutateAsync(intent.body);
        renewal?.onSaved();
        await renewal?.refresh();
      } else {
        await create.mutateAsync(intent.body);
        useChosenLawyer.getState().forget(caseId);
        toast.success(t("Request sent to {name}", { name: lawyer.name }), {
          description: t("Follow the consultation request in your case."),
          link: { href: `/cases/${caseId}?tab=lawyer`, label: t("Go to my case") },
        });
      }
      onClose();
    } catch (err) {
      if (ambiguousConsent(err)) {
        setRetry(intent);
        setMessage(t("We couldn’t confirm whether your request was saved. Retry with the same details."));
      } else {
        setRetry(null);
        if (staleConsent(err)) {
          setMessage(t("The materials or consent wording changed. Review them and choose again."));
          refreshReview();
        } else {
          setMessage(err instanceof Error ? err.message : t("Couldn’t save your consent."));
        }
      }
    } finally {
      sending.current = false;
    }
  }

  function submit({ input, wording, token }: Review) {
    const selection = { lawyerId: input.lawyerId, summaryVersion: input.summaryVersion,
      sharedDocumentIds: [...input.sharedDocumentIds], shareConversation: input.shareConversation };
    const approvalConsent = { scopeToken: token, sharingVersion: wording.sharingVersion,
      purposes: wording.approvalPermissions.map((p) => p.purpose) };
    if (renewal) {
      void send({ kind: "renew", body: { ...selection, approvalConsent, id: renewal.id, expectedGenerationId: renewal.state.generationId } });
    } else {
      void send({ kind: "create", body: { ...selection, approvalConsent, note: "", idempotencyKey: crypto.randomUUID(),
        consentVersion: wording.consentVersion, sharing: { version: wording.requestVersion,
          purposes: wording.requests.map((p) => p.purpose), names: names.split("\n").map((n) => n.trim()).filter(Boolean) } } });
    }
  }

  return <Modal open onClose={onClose} locked={pending} size="lg"
    title={renewal ? t("Review updated consultation materials") : t("Request {name}", { name: lawyer.name })}
    subtitle={t("Only {name} will receive this consultation request.", { name: lawyer.name })}>
    {message && <p role="alert">{message}</p>}
    {retry ? <Button className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink max-md:!h-11" disabled={pending} onClick={() => void send(retry)}>{renewal && pending ? t("Saving…") : t("Try again")}</Button> :
      <fieldset disabled={pending} className="grid min-w-0 gap-4">
        {available && Array.isArray(available.documents) && <>
          {!renewal && <section className="grid gap-2">
            <h3 className="font-semibold">{t("What the lawyer sees when you send")}</h3>
            <p className="whitespace-pre-wrap break-words">{available.requestSummary}</p>
            <ul className="list-disc pl-5">{available.caseAreas?.map((area) => <li key={area}>{area}</li>)}</ul>
          </section>}
          <ConsultationPicker {...{fileIds, setFileIds, shareConversation, setShareConversation}}
            availableFiles={available.documents} privatePreviewCaseId={caseId} />
          {missing && <div role="alert">{t("A previously selected file is unavailable. Review your selection.")}
            <button type="button" className="block underline" onClick={() => setFileIds(fileIds.filter((id) => available.documents.some((d) => d.id === id)))}>
              {t("Remove unavailable files and review")}
            </button>
          </div>}
        </>}
        {!renewal && <label className="grid gap-2">{t("Names for the conflict check (optional, one per line)")}
          <textarea className="rounded-input border border-line-input bg-surface p-3" value={names} maxLength={2400} rows={3}
            onChange={(event) => setNames(event.target.value)} />
        </label>}
        {input && wording && profile.data?.registrationNumber ? <ScopeReview key={JSON.stringify([caseId, input, wording, revision])}
          {...{caseId, input, wording, submit, refreshReview, names}} registration={profile.data.registrationNumber}
          firm={profile.data.firmName} renewal={!!renewal} saving={renew.isPending} /> :
          !missing && (preview.isFetching || consent.isFetching || profile.isFetching
            ? <p role="status">{t("Loading case summary…")}</p>
            : <button type="button" onClick={refreshReview}>{t("Couldn’t load the sharing details. Try again.")}</button>)}
      </fieldset>}
  </Modal>;
}

function ScopeReview({ caseId, input, wording, names, registration, firm, renewal, saving, submit, refreshReview }: {
  caseId: string; input: ScopeInput; wording: Wording; names: string; registration: string; firm?: string | null;
  renewal: boolean; saving: boolean; submit: (review: Review) => void; refreshReview: () => void;
}) {
  // The parent keys this component by the complete scope and wording. Each selection starts unchecked.
  const t = useT();
  const [selection] = useState(input);
  const [scope, setScope] = useState<ConsultationScope>();
  const [failure, setFailure] = useState<"expired" | "unavailable" | "refresh">();
  useEffect(() => {
    let active = true;
    let expiry: ReturnType<typeof setTimeout>;
    issueConsentScope(caseId, selection).then((result) => {
      if (!active) return;
      if (!matchesSelection(result, selection)) throw new Error();
      const remaining = Date.parse(result.expiresAt) - Date.now();
      if (remaining <= 0) throw new Error();
      setScope(result);
      expiry = setTimeout(() => {
        setScope(undefined);
        setFailure("expired");
      }, remaining);
    }).catch((err) => {
      if (!active) return;
      setFailure(err instanceof ApiError && err.code === "CONSULTATION_REVISION_UNAVAILABLE" ? "unavailable" : "refresh");
    });
    return () => { active = false; clearTimeout(expiry); };
  }, [caseId, selection]);

  if (failure) return <div role="alert">
    {failure === "expired" ? t("Your sharing preview expired.") : failure === "unavailable"
      ? t("A selected file version is unavailable. Change the selection or try again.")
      : t("Couldn’t verify the sharing details. Refresh the materials and consent wording.")}
    {" "}<button type="button" className="underline" onClick={refreshReview}>{t("Refresh preview")}</button>
  </div>;
  if (!scope) return <p role="status">{t("Checking sharing details…")}</p>;
  return <>
    <section className="grid gap-2 rounded-input border border-line bg-subtle p-4">
      <h3 className="font-semibold">{t("What {name} receives after approving", {name: scope.lawyer.name})}</h3>
      <p>{t("{firm} · Registration {number}", {firm: firm ?? t("Solo practice"), number: registration})}</p>
      <p className="whitespace-pre-wrap break-words">{scope.summary || t("No case summary available.")}</p>
      {scope.documents.length ? <ul className="list-disc pl-5">{scope.documents.map((d) => <li className="break-words" key={d.id}>{d.name}</li>)}</ul> : <p>{t("No files selected")}</p>}
      <p>{scope.shareConversation ? t("AI conversation included") : t("AI conversation excluded")}</p>
      <p className="whitespace-pre-line">{wording.text}</p>
    </section>
    <PurposeChecks key={names} {...{wording, renewal, saving}} onAccept={() => {
      if (Date.now() >= Date.parse(scope.expiresAt)) refreshReview();
      else submit({ input, wording, token: scope.scopeToken });
    }} />
  </>;
}

function PurposeChecks({ wording, renewal, saving, onAccept }: { wording: Wording; renewal: boolean; saving: boolean; onAccept: () => void }) {
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const t = useT();
  const group = (title: string, permissions: Permission[]) => <fieldset className="grid gap-2">
    <legend className="mb-2 font-semibold">{title}</legend>
    {permissions.map(({purpose, text}) => <label key={purpose} className="flex items-start gap-2">
      <input type="checkbox" className={checkboxClass} checked={!!checked[purpose]} onChange={(e) => setChecked({...checked, [purpose]: e.target.checked})} /><span className="min-w-0">{text}</span>
    </label>)}
  </fieldset>;
  const required = renewal ? wording.approvalPermissions : [...wording.requests, ...wording.approvalPermissions];
  return <>
    {!renewal && group(t("Consent when sending the request"), wording.requests)}
    {group(t("Consent for sharing after approval"), wording.approvalPermissions)}
    <Button size="xl" className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink" disabled={saving || !required.every((p) => checked[p.purpose])} onClick={onAccept}>
      {renewal ? saving ? t("Saving…") : t("Agree to share the updated materials") : t("Send request")}
    </Button>
  </>;
}
