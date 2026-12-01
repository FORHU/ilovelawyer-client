"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { ApiError } from "@/lib/api/fetch";
import { Button } from "@/components/ui/button";
import { ErrorBox } from "@/components/ui/banner";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/lib/cn";
import { firstName, formatDateTime } from "@/lib/format";
import { useLawyerQuery } from "@/lib/lawyers/marketplace";
import { useChosenLawyer } from "@/lib/lawyers/chosen-lawyer";
import { toast } from "@/lib/toast";
import {
  LAWYER_NOTE_MAX_LENGTH,
  useConsentQuery,
  useCreateLawyerRequestMutation,
  useLawyerRequestForm,
  type RequestedLawyer,
} from "@/lib/lawyer-requests/api";

import { ChooseLawyerLink } from "@/components/lawyers/choose-lawyer-link";
import { useSite } from "@/components/site/site-provider";
import { useT } from "@/components/site/language-provider";
/** The request form: a note for the lawyer, then the consent (the anonymised summary, names only
 * for the conflict check, the lawyer keeping a copy) and the referral-fee disclosure, which the
 * client must agree to. Sending creates the request (POST /api/client/lawyer-requests). Mounted
 * once in the app shell; opened with useLawyerRequestForm.getState().openFor(caseId), or
 * openFor(caseId, lawyer) to ask one lawyer by name first (Find a lawyer), with its own consent. */
export function LawyerRequestModal() {
  const caseId = useLawyerRequestForm((s) => s.caseId);
  const lawyer = useLawyerRequestForm((s) => s.lawyer);
  const kr = useSite().code === "KR";
  const t = useT();
  const close = useLawyerRequestForm((s) => s.close);
  if (kr && caseId && !lawyer) {
    return <Modal open onClose={close} title={t("Choose a lawyer for this consultation")}>
      <ChooseLawyerLink caseId={caseId} onChoose={close} />
    </Modal>;
  }
  // Keyed by case and lawyer, so each opening starts with an empty form.
  return caseId ? <RequestForm key={`${caseId}:${lawyer?.id ?? ""}`} caseId={caseId} lawyer={lawyer} /> : null;
}

function RequestForm({ caseId, lawyer }: { caseId: string; lawyer: RequestedLawyer | null }) {
  const t = useT();
  const close = useLawyerRequestForm((s) => s.close);
  const pathname = usePathname();
  const kr = useSite().code === "KR";
  const consent = useConsentQuery(true, !!lawyer);
  const name = lawyer ? (firstName(lawyer.name) ?? lawyer.name) : null;
  const create = useCreateLawyerRequestMutation(caseId);
  const [note, setNote] = useState("");
  const [agreedVersion, setAgreedVersion] = useState<string | null>(null);
  const wording = kr && consent.data?.workflow !== "KR_DIRECT" ? undefined : consent.data;
  const profile = useLawyerQuery(kr ? lawyer?.id ?? "" : "");
  const [choices, setChoices] = useState<Record<string, boolean>>({});
  const [names, setNames] = useState("");
  const permissions = wording?.permissions ?? [];
  const keyFor = (purpose: string) => `${wording?.sharingVersion}:${purpose}`;
  const agreed = kr ? Boolean(profile.data?.id === lawyer?.id && profile.data?.registrationNumber && wording?.sharingVersion && permissions.length && permissions.every((p) => choices[keyFor(p.purpose)])) : !!wording && wording.version === agreedVersion;
  const [error, setError] = useState("");

  const submit = () => {
    if (!wording || !agreed || create.isPending || (kr && !lawyer)) return;
    setError("");
    create.mutate(
      { note: note.trim(), consentVersion: wording.version,
        ...(kr && wording.sharingVersion ? { sharing: { version: wording.sharingVersion, purposes: permissions.map((p) => p.purpose), names: names.split("\n").map((n) => n.trim()).filter(Boolean) } } : {}), ...(lawyer ? { lawyerId: lawyer.id } : {}) },
      {
        onSuccess: (sent) => {
          close();
          // Sent: a lawyer chosen first for this case has had their turn, by name or not.
          useChosenLawyer.getState().forget(caseId);
          // Sent from the case itself, its Lawyer tab already shows the request: no link back to it.
          const link = pathname === `/cases/${caseId}` ? undefined : { href: `/cases/${caseId}`, label: t("Go to my case") };
          if (kr && lawyer) {
            toast.success(t("Request sent to {name}", { name: lawyer.name }), {
              description: t("Follow the consultation request in your case."),
              link: { href: `/cases/${caseId}?tab=lawyer`, label: t("Go to my case") },
            });
          } else if (name) {
            toast.success(t("Request sent to {name}", { name }), {
              description: sent.routingExpiresAt
                ? t("Only {name} can take it up, until {date}. If they can’t, it goes to other matching lawyers automatically.", { name, date: formatDateTime(sent.routingExpiresAt) })
                : t("Only {name} can take it up for the next 24 hours. If they can’t, it goes to other matching lawyers automatically.", { name }),
              link,
            });
          } else {
            toast.success(t("We’re finding you a lawyer"), {
              description: t("Your case goes to verified lawyers who match it. Up to 3 can send you a quote, and we’ll email you when one picks it up."),
              link,
            });
          }
        },
        onError: (err) => {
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
          if (name && err instanceof ApiError && err.code === "LAWYER_NOT_A_MATCH") {
            if (kr) { setError("이 변호사는 해당 분야의 상담을 받지 않습니다. 다른 변호사를 선택해 주세요."); return; }
            setError(t("{name} doesn't take cases like this one. Close this and let us match you instead, or pick another lawyer.", { name }));
            return;
          }
          if (name && err instanceof ApiError && err.code === "LAWYER_NOT_AVAILABLE") {
            setError(t("{name} isn’t taking new requests right now", { name }));
            return;
          }
          setError(err instanceof Error ? err.message : t("Couldn't send your request. Try again."));
        },
      },
    );
  };

  return (
    <Modal
      open
      onClose={close}
      locked={create.isPending}
      // Wide enough that the note, the consent and the button fit on screen without scrolling.
      size="lg"
      title={lawyer ? t("Request {name}", { name: lawyer.name }) : t("Get a lawyer")}
      subtitle={
        kr && lawyer ? t("Only {name} will receive this consultation request.", { name: lawyer.name }) : name
          ? t("{name}, and only {name} at first, sees an anonymised version of your overview — your timeline, goals and questions — and can offer to take your case on.", { name })
          : t("Verified lawyers see an anonymised version of your overview — your timeline, goals and questions — and can offer to take your case on.")
      }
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
        <div className="text-right text-xs text-muted">
          {note.length}/{LAWYER_NOTE_MAX_LENGTH}
        </div>
      </div>}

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
          {kr && lawyer && <strong>{t("Recipient: {name}", { name: lawyer.name })}</strong>}
          <div className="whitespace-pre-line">{wording.consentText}</div>
          {wording.referralDisclosure && <div className="border-t border-line pt-3 font-medium text-ink">{wording.referralDisclosure}</div>}
        </div>
      )}

      {kr ? <fieldset className="grid gap-3">
        <legend>{lawyer?.name} · {profile.data?.firmName ?? "개인 사무소"} · 등록번호 {profile.data?.registrationNumber ?? "확인 중"}</legend>
        <label>이해충돌 확인용 이름 (선택 사항, 한 줄에 한 명)<textarea className="block w-full border" value={names} maxLength={2400} onChange={(e) => setNames(e.target.value)} /></label>
        {permissions.map(({ purpose, text }) => <label key={keyFor(purpose)} className="flex gap-2"><input type="checkbox" checked={!!choices[keyFor(purpose)]} onChange={(e) => setChoices({ ...choices, [keyFor(purpose)]: e.target.checked })} />{lawyer?.name} 변호사에게 {text}</label>)}
      </fieldset> : <button
        type="button"
        role="checkbox"
        aria-checked={agreed}
        disabled={!wording}
        onClick={() => setAgreedVersion(agreed ? null : (wording?.version ?? null))}
        className="group flex cursor-pointer items-start gap-2.5 border-0 bg-transparent p-0 text-left disabled:cursor-default disabled:opacity-60"
      >
        <span className={cn("relative mt-0.5 size-4 shrink-0 border-2 bg-surface transition-colors", agreed ? "border-ink" : "border-line group-hover:border-gold")}>
          {agreed && <span className="absolute inset-0.5 bg-ink" />}
        </span>
        <span className="text-[13px] text-ink">{t("I agree to share my case this way.")}</span>
      </button>}

      {error && <ErrorBox message={error} />}

      <Button size="xl" className="w-full disabled:!opacity-60" disabled={!agreed || !wording || create.isPending} onClick={submit}>
        {create.isPending ? t("Sending…") : error && error !== t("The consent wording has just been updated. Please read it again.") ? t("Try again") : t("Send request")}
      </Button>
    </Modal>
  );
}
