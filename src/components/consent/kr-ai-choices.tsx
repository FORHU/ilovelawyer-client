"use client";

import { useLanguage, useT } from "@/components/site/language-provider";
import { useIsMutating } from "@tanstack/react-query";
import { useConsents, type ConsentState } from "@/lib/consent/consents";
import { useSetSensitiveInfoMutation } from "@/lib/consent/sensitive-info";
import {
  krAiNoticeKey,
} from "@/lib/consent/kr-ai";
import { useKrAiTransferNotice } from "@/lib/consent/kr-ai-query";
import { useQueryClient } from "@tanstack/react-query";

function ChoiceStatus({ answer, loading }: { answer?: ConsentState; loading: boolean }) {
  const t = useT();
  if (!answer) return loading ? t("Loading your choice…") : t("Choice unavailable");
  if (answer.status === "withdrawn") return t("Declined or withdrawn");
  if (answer.status === "not_set") return t("No choice recorded");
  if (answer.outdated) return t("Your previous agreement needs renewal");
  return t("Agreed");
}

export function KrAiChoices({
  source,
}: {
  source: "settings" | "case_step" | "first_login";
}) {
  const { t, lang } = useLanguage();
  const notice = useKrAiTransferNotice();
  const disclosure = notice.data?.[lang];
  const queryClient = useQueryClient();
  const saving = useIsMutating({ mutationKey: ["sensitive-information-choice"] }) > 0;
  const consents = useConsents();
  const sensitive = useSetSensitiveInfoMutation();
  const transfer = useSetSensitiveInfoMutation("OVERSEAS_TRANSFER_AI");
  const choices = [
    {
      title: t("Sensitive information processing"),
      purpose: "SENSITIVE_INFO",
      label: t("I agree to sensitive information processing"),
      text: t("Sensitive information may include beliefs, joining or leaving trade unions or political parties, political views, health, sex life, genetic information, criminal records, identifying biometric information, race or ethnicity. It is used to analyse questions and documents for your case. Do not enter or upload a resident registration number. You can still create cases, upload documents and request a lawyer if you decline or withdraw."),
      change: sensitive,
      available: true,
    },
    {
      title: t("Allow overseas processing for AI (optional)"),
      purpose: "OVERSEAS_TRANSFER_AI",
      label: t("I agree to overseas processing for AI"),
      text: disclosure
        ? t("If you agree, we’ll send your story, questions and relevant case details to the providers listed below so AI can summarize what happened and help you understand your case. Agreeing can also start analysis of documents you previously uploaded that are waiting for processing.")
        : notice.data
          ? t("The English transfer notice is unavailable. Select Korean to read the published notice.")
          : notice.isError
            // A failed request used to read as "not published yet", so QA couldn't tell the two apart.
            ? t("We couldn’t load the overseas transfer notice, so this choice is locked for now.")
            : notice.isPending
              ? t("Loading the overseas transfer notice…")
              : t("AI story processing is unavailable while we prepare the overseas transfer notice."),
      change: transfer,
      available: !!disclosure,
    },
  ];
  // Unpublished on purpose: say plainly the box stays locked and what to do instead.
  const unpublished = notice.data === null;
  return (
    <div className="grid gap-4">
      {consents.isError && (
        <p role="alert">
          {t("Could not load your choices.")}{" "}
          <button type="button" className="underline" onClick={() => void consents.refetch()}>{t("Try again")}</button>
        </p>
      )}
      {choices.map(({ title, purpose, text, label, change, available }) => {
        const answer = consents.data?.find((c) => c.purpose === purpose);
        const outdated = !!answer?.outdated || (purpose === "OVERSEAS_TRANSFER_AI" &&
          answer?.status === "granted" && !!notice.data && answer.version !== notice.data.version);
        const granted = answer?.status === "granted" && !outdated;
        return (
          <fieldset key={purpose} className="grid min-w-0 gap-3 rounded-card border border-line bg-surface p-5 text-sm leading-[1.6]">
            {/* Floated, a legend is laid out inside the box instead of across its top border. */}
            <legend className="float-left text-[15px] font-semibold">{title}</legend>
            <p>{text}</p>
            {purpose === "OVERSEAS_TRANSFER_AI" && unpublished && (
              <p>{t("Until the notice is published, this box stays locked and AI can’t read your story. You can still create your case with the manual form.")}</p>
            )}
            {purpose === "OVERSEAS_TRANSFER_AI" && notice.isError && !notice.data && (
              <button type="button" className="justify-self-start underline" onClick={() => void notice.refetch()}>
                {t("Try again")}
              </button>
            )}
            {purpose === "OVERSEAS_TRANSFER_AI" && disclosure && (
              <>
                <p lang={lang} className="whitespace-pre-line">{disclosure}</p>
                <p>{t("You can leave this box unchecked and still create a case manually. You can withdraw your consent at any time in Settings.")}</p>
              </>
            )}
            <label className="flex min-h-11 items-center gap-3">
              <input
                type="checkbox"
                className="size-5 shrink-0 accent-gold"
                checked={granted}
                disabled={!answer || saving || (!granted && !available)}
                onChange={(event) => change.mutate(
                  { granted: event.currentTarget.checked, source, noticeVersion: purpose === "OVERSEAS_TRANSFER_AI" ? notice.data?.version : undefined },
                  { onError: () => void queryClient.invalidateQueries({ queryKey: krAiNoticeKey }) },
                )}
              />
              {label}
            </label>
            <p role="status" className={granted ? "sr-only" : undefined}><ChoiceStatus answer={answer && { ...answer, outdated }} loading={consents.isPending} /></p>
            {answer?.status === "granted" && !granted && (
              <button type="button" className="justify-self-start underline" disabled={saving}
                onClick={() => change.mutate({ granted: false, source })}>
                {t("Withdraw previous agreement")}
              </button>
            )}
            {change.isError && (
              <p role="alert">{t("Couldn’t save your answer. Try again.")}</p>
            )}
          </fieldset>
        );
      })}
      <a className="underline" href="/privacy" target="_blank" rel="noreferrer">
        {t("Read the Privacy Policy")}
      </a>
    </div>
  );
}
