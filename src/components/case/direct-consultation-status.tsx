"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { staleConsent } from "@/lib/lawyer-requests/scoped-consent";
import { useLawyerQuery } from "@/lib/lawyers/marketplace";
import { useT } from "@/components/site/language-provider";
import { useApprovalConsents, useConsentQuery, useLawyerRequestQuery, useWithdrawLawyerRequestMutation } from "@/lib/lawyer-requests/api";
import { useSession } from "@/lib/auth/session";
import { useSite } from "@/components/site/site-provider";
import { ScopedConsultationForm } from "./scoped-consultation-form";
import type { LawyerTabProps } from "./lawyer-tab";
import { LawyerMessages } from "./lawyer-messages";
import { EngagedStage, WithdrawControl } from "./lawyer-stages";

export function DirectConsultationStatus({ c, request }: LawyerTabProps) {
  const t = useT();
  const krClaim = useSite().code === "KR" && request.workflow === "KR_DIRECT" && request.status === "CLAIMED";
  const needsKoreanSharing = krClaim && !request.approvalConsentState && !request.approvalConsented;
  const scopedStale = krClaim && request.approvalConsentState?.status === "STALE";
  const userId = useSession((s) => s.user?.id);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [renewalMessage, setRenewalMessage] = useState("");
  const detail = useLawyerRequestQuery(scopedStale && reviewOpen ? request.id : null);
  const current = detail.data;
  const state = current?.approvalConsentState;
  const withdraw = useWithdrawLawyerRequestMutation(c.id);
  const name = request.requestedLawyer?.name ?? request.lawyer?.name ?? t("your lawyer");
  const approved = request.status === "ENGAGED";
  const review = request.status === "CLAIMED";
  const pending = request.status === "REQUESTED" || request.status === "ROUTED" || review;
  const wording = useConsentQuery(needsKoreanSharing, true, request.selectiveSharing === true);
  const profile = useLawyerQuery(needsKoreanSharing ? request.requestedLawyer?.id ?? "" : "");
  const save = useApprovalConsents(c.id);
  const saving = useRef(false);
  const [consentSaved, setConsentSaved] = useState(false);
  const endRequested = useRef(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (request.status === "CLOSED" && endRequested.current) {
      headingRef.current?.focus();
      endRequested.current = false;
    }
  }, [request.status]);
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const choices = wording.data?.approvalPermissions ?? [];
  const version = wording.data?.sharingVersion;
  const keyFor = (purpose: string) => `${request.id}:${request.requestedLawyer?.id}:${version}:${purpose}`;
  const refreshingWording = staleConsent(save.error) && (wording.isFetching || wording.isError);
  const canSave = !refreshingWording && request.requestedLawyer && profile.data?.id === request.requestedLawyer.id &&
    profile.data.registrationNumber && version && choices.length > 0 && choices.every((p) => checked[keyFor(p.purpose)]);
  async function saveConsent() {
    if (!canSave || !request.requestedLawyer || !version || saving.current) return;
    saving.current = true;
    try {
      await save.mutateAsync({ id: request.id, lawyerId: request.requestedLawyer.id, version, purposes: choices.map((p) => p.purpose) });
      setConsentSaved(true);
    } catch (error) {
      if (staleConsent(error)) {
        setChecked({});
        void wording.refetch();
      }
    } finally {
      saving.current = false;
    }
  }
  const heading = approved ? t("Consultation request approved") : review ? t("Lawyer reviewing") :
    pending ? t("Request sent to {name}", { name }) : t("Consultation request ended");
  return (
    <section aria-labelledby="consultation-request-status" className="flex flex-col gap-4 rounded-card border border-line bg-surface p-5 md:p-8">
      <h2 id="consultation-request-status" ref={headingRef} tabIndex={-1} className="font-display text-2xl">{heading}</h2>
      <p className="font-semibold">{t("Recipient: {name}", { name })}</p>
      {pending && <p>{review
        ? t("Your lawyer can now check the parties for a conflict of interest.")
        : t("Only the chosen lawyer can review the case area and general request.")}</p>}
      {scopedStale && <div className="grid gap-2">
        <p>{t("Your consultation materials changed. Review what you are sharing before your lawyer approves.")}</p>
        <Button variant="soft" size="sm" className="justify-self-start focus-visible:outline-2 focus-visible:outline-offset-2 max-md:!h-11" onClick={() => {
          setRenewalMessage("");
          setConsentSaved(false);
          if (reviewOpen) void detail.refetch();
          setReviewOpen(true);
        }}>{t("Review updated materials")}</Button>
        {reviewOpen && detail.isFetching && <p role="status">{t("Checking the consultation request…")}</p>}
        {reviewOpen && !detail.isFetching && (detail.isError || !current || current.caseId !== c.id ||
          current.status !== "CLAIMED" || !current.requestedLawyer || current.requestedLawyer.id !== request.requestedLawyer?.id ||
          state?.mode !== "SCOPED_V1" || state.status !== "STALE" || !state.generationId ||
          !Array.isArray(state.sharedDocumentIds) || typeof state.shareConversation !== "boolean"
          ? <p role="status">{t("The request changed or its sharing details are unavailable.")}</p>
          : <ScopedConsultationForm key={`${userId}:${current.id}:${state.generationId}`} caseId={current.caseId}
              lawyer={current.requestedLawyer} renewal={{ id: current.id, state, refresh: detail.refetch,
                message: renewalMessage, setMessage: setRenewalMessage, onSaved: () => setConsentSaved(true) }}
              onClose={() => setReviewOpen(false)} />)}
      </div>}
      {needsKoreanSharing && <fieldset disabled={save.isPending || (refreshingWording && wording.isFetching)} className="grid gap-3 rounded border p-4">
        <legend>{t("Consent for sharing after approval")}</legend>
        <p>{name} · {t("{firm} · Registration {number}", { firm: profile.data?.firmName ?? t("Solo practice"), number: profile.data?.registrationNumber ?? t("Checking…") })}</p>
        {choices.map(({ purpose, text }) => (
          <label className="flex gap-2" key={keyFor(purpose)}>
            <input type="checkbox" checked={!!checked[keyFor(purpose)]}
              onChange={(e) => setChecked({ ...checked, [keyFor(purpose)]: e.target.checked })} />
            {t("{name}: {permission}", { name, permission: text })}
          </label>
        ))}
        <Button variant="dark" size="sm" className="justify-self-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink max-md:!h-11"
          disabled={!canSave || save.isPending || save.isSuccess} onClick={saveConsent}>
          {save.isPending ? t("Saving…") : t("Save consent")}
        </Button>
        {save.isError && <p role="alert">{staleConsent(save.error)
          ? t("The materials or consent wording changed. Review them and choose again.") : t("Couldn’t save your consent.")}</p>}
        {refreshingWording && wording.isError && <Button variant="soft" className="justify-self-start max-md:!h-11" onClick={() => void wording.refetch()}>{t("Refresh preview")}</Button>}
      </fieldset>}
      {krClaim && <div role="status" className="empty:sr-only">{!scopedStale && consentSaved && t("Consent saved.")}</div>}
      {pending && <WithdrawControl request={request} withdraw={withdraw} />}
      {approved && <p>{t("Contact your lawyer to arrange the consultation. Approval does not book an appointment.")}</p>}
      {approved && <EngagedStage c={c} request={request} onEnding={(ending) => { endRequested.current = ending; }} />}
      {request.status === "CLOSED" && request.engagedAt &&
        <LawyerMessages c={c} requestId={request.id} lawyerName={name} closed />}
    </section>
  );
}
