"use client";

import { useT } from "@/components/site/language-provider";
import { useWithdrawLawyerRequestMutation } from "@/lib/lawyer-requests/api";
import type { LawyerTabProps } from "./lawyer-tab";
import { LawyerMessages } from "./lawyer-messages";
import { EngagedStage, WithdrawControl } from "./lawyer-stages";

export function KrConsultationStatus({ c, request }: LawyerTabProps) {
  const t = useT();
  const withdraw = useWithdrawLawyerRequestMutation(c.id);
  const name = request.requestedLawyer?.name ?? request.lawyer?.name ?? t("your lawyer");
  const approved = request.status === "ENGAGED";
  const review = request.status === "CLAIMED";
  const pending = request.status === "REQUESTED" || request.status === "ROUTED" || review;
  const heading = approved ? t("Consultation request approved") : review ? t("Lawyer reviewing") :
    pending ? t("Request sent to {name}", { name }) : t("Consultation request ended");
  return (
    <section aria-labelledby="kr-request-status" className="flex flex-col gap-4 rounded-card border border-line bg-surface p-5 md:p-8">
      <h2 id="kr-request-status" className="font-display text-2xl">{heading}</h2>
      <p className="font-semibold">{t("Recipient: {name}", { name })}</p>
      {pending && <p>{review
        ? t("Your lawyer can now check the parties for a conflict of interest.")
        : t("Only the chosen lawyer can review the case area and general request.")}</p>}
      {pending && <WithdrawControl request={request} withdraw={withdraw} />}
      {approved && <p>{t("Contact your lawyer to arrange the consultation. Approval does not book an appointment.")}</p>}
      {approved && <EngagedStage c={c} request={request} />}
      {request.status === "CLOSED" && request.engagedAt &&
        <LawyerMessages c={c} requestId={request.id} lawyerName={name} closed />}
    </section>
  );
}
