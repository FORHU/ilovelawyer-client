"use client";

import { useLanguage, useT } from "@/components/site/language-provider";
import { useIsMutating } from "@tanstack/react-query";
import { useConsents, type ConsentState } from "@/lib/consent/consents";
import { useSetSensitiveInfoMutation } from "@/lib/consent/sensitive-info";
import {
  transferDisclosureFor,
  transferPublished,
} from "@/lib/consent/kr-ai";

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
  const disclosure = transferDisclosureFor(lang);
  const saving = useIsMutating({ mutationKey: ["sensitive-information-choice"] }) > 0;
  const consents = useConsents();
  const sensitive = useSetSensitiveInfoMutation();
  const transfer = useSetSensitiveInfoMutation("OVERSEAS_TRANSFER_AI");
  const choices = [
    {
      title: t("Sensitive information processing"),
      purpose: "SENSITIVE_INFO",
      text: t("Sensitive information may include beliefs, joining or leaving trade unions or political parties, political views, health, sex life, genetic information, criminal records, identifying biometric information, race or ethnicity. It is used to analyse questions and documents for your case. Do not enter or upload a resident registration number. You can still create cases, upload documents and request a lawyer if you decline or withdraw."),
      change: sensitive,
      available: true,
    },
    {
      title: t("Allow overseas processing for AI (optional)"),
      purpose: "OVERSEAS_TRANSFER_AI",
      text: disclosure
        ? t("If you agree, we’ll send your story, questions and relevant case details to the providers listed below so AI can summarize what happened and help you understand your case. Agreeing can also start analysis of documents you previously uploaded that are waiting for processing.")
        : transferPublished
          ? t("The English transfer notice is unavailable. Select Korean to read the published notice.")
          : t("AI story processing is unavailable while we prepare the overseas transfer notice."),
      change: transfer,
      available: !!disclosure,
    },
  ];
  return (
    <div className="grid gap-4">
      {consents.isError && (
        <p role="alert">
          {t("Could not load your choices.")}{" "}
          <button type="button" className="underline" onClick={() => void consents.refetch()}>{t("Try again")}</button>
        </p>
      )}
      {choices.map(({ title, purpose, text, change, available }) => {
        const answer = consents.data?.find((c) => c.purpose === purpose);
        const granted = answer?.status === "granted" && !answer.outdated;
        return (
          <fieldset key={purpose} className="grid gap-2 rounded border p-3">
            <legend>{title}</legend>
            <p>{text}</p>
            {purpose === "OVERSEAS_TRANSFER_AI" && disclosure && (
              <>
                <p lang={lang} className="whitespace-pre-line">{disclosure}</p>
                <p>{t("You can choose Decline and still create a case manually. You can withdraw your consent at any time in Settings.")}</p>
              </>
            )}
            <p role="status"><ChoiceStatus answer={answer} loading={consents.isPending} /></p>
            <div className="flex gap-4">
              <button
                type="button"
                disabled={!answer || !available || granted || saving}
                onClick={() => change.mutate({ granted: true, source })}
              >
                {t("I agree")}
              </button>
              <button
                type="button"
                disabled={!answer || answer.status === "withdrawn" || saving}
                onClick={() => change.mutate({ granted: false, source })}
              >
                {answer?.status === "granted" ? t("Withdraw") : t("Decline")}
              </button>
            </div>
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
