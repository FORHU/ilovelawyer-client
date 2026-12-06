"use client";

import { useState } from "react";
import { useLawyerQuery } from "@/lib/lawyers/marketplace";
import { useT } from "@/components/site/language-provider";
import { useApprovalConsents, useConsentQuery, useWithdrawLawyerRequestMutation } from "@/lib/lawyer-requests/api";
import type { LawyerTabProps } from "./lawyer-tab";
import { LawyerMessages } from "./lawyer-messages";
import { EngagedStage, WithdrawControl } from "./lawyer-stages";

export function DirectConsultationStatus({ c, request }: LawyerTabProps) {
  const t = useT();
  const needsKoreanSharing = request.workflow === "KR_DIRECT" && request.status === "CLAIMED" && !request.approvalConsented;
  const withdraw = useWithdrawLawyerRequestMutation(c.id);
  const name = request.requestedLawyer?.name ?? request.lawyer?.name ?? t("your lawyer");
  const approved = request.status === "ENGAGED";
  const review = request.status === "CLAIMED";
  const pending = request.status === "REQUESTED" || request.status === "ROUTED" || review;
  const wording = useConsentQuery(needsKoreanSharing, true, request.selectiveSharing === true);
  const profile = useLawyerQuery(needsKoreanSharing ? request.requestedLawyer?.id ?? "" : "");
  const save = useApprovalConsents(c.id);
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const choices = wording.data?.approvalPermissions ?? [];
  const version = wording.data?.sharingVersion;
  const keyFor = (purpose: string) => `${request.id}:${request.requestedLawyer?.id}:${version}:${purpose}`;
  const heading = approved ? t("Consultation request approved") : review ? t("Lawyer reviewing") :
    pending ? t("Request sent to {name}", { name }) : t("Consultation request ended");
  return (
    <section aria-labelledby="consultation-request-status" className="flex flex-col gap-4 rounded-card border border-line bg-surface p-5 md:p-8">
      <h2 id="consultation-request-status" className="font-display text-2xl">{heading}</h2>
      <p className="font-semibold">{t("Recipient: {name}", { name })}</p>
      {pending && <p>{review
        ? t("Your lawyer can now check the parties for a conflict of interest.")
        : t("Only the chosen lawyer can review the case area and general request.")}</p>}
      {needsKoreanSharing && <fieldset className="grid gap-3 rounded border p-4">
        <legend>상담 승인 단계의 자료 제공 동의</legend>
        <p>{name} · {profile.data?.firmName ?? "개인 사무소"} · 등록번호 {profile.data?.registrationNumber ?? "확인 중"}</p>
        {choices.map(({ purpose, text }) => <label className="flex gap-2" key={keyFor(purpose)}><input type="checkbox" checked={!!checked[keyFor(purpose)]} onChange={(e) => setChecked({ ...checked, [keyFor(purpose)]: e.target.checked })} />{name} 변호사에게 {text}</label>)}
        <button type="button" disabled={!profile.data?.registrationNumber || !choices.length || !version || !choices.every((p) => checked[keyFor(p.purpose)]) || save.isPending} onClick={() => {
          if (version && request.requestedLawyer) save.mutate({ id: request.id, lawyerId: request.requestedLawyer.id, version, purposes: choices.map((p) => p.purpose) });
        }}>동의 저장</button>
        {save.isError && <p role="alert">저장하지 못했습니다. 요청 상태를 다시 확인하세요.</p>}
      </fieldset>}
      {pending && <WithdrawControl request={request} withdraw={withdraw} />}
      {approved && <p>{t("Contact your lawyer to arrange the consultation. Approval does not book an appointment.")}</p>}
      {approved && <EngagedStage c={c} request={request} />}
      {request.status === "CLOSED" && request.engagedAt &&
        <LawyerMessages c={c} requestId={request.id} lawyerName={name} closed />}
    </section>
  );
}
