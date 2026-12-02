"use client";

import { useT } from "@/components/site/language-provider";
import { useIsMutating } from "@tanstack/react-query";
import { useConsents } from "@/lib/consent/consents";
import { useSetSensitiveInfoMutation } from "@/lib/consent/sensitive-info";
import {
  transferDisclosure,
  transferPublished,
} from "@/lib/consent/kr-ai";

export function KrAiChoices({
  source,
}: {
  source: "settings" | "case_step" | "first_login";
}) {
  const t = useT();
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
      title: t("Overseas transfer of personal information for AI"),
      purpose: "OVERSEAS_TRANSFER_AI",
      text: transferPublished
        ? transferDisclosure
        : t("The overseas transfer notice has not been published. This AI option is unavailable."),
      change: transfer,
      available: transferPublished,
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
            <p className="whitespace-pre-line" lang={purpose === "OVERSEAS_TRANSFER_AI" && transferPublished ? "ko" : undefined}>{text}</p>
            <p role="status">
              {granted
                ? t("Agreed")
                : answer?.status === "withdrawn"
                  ? t("Declined or withdrawn")
                  : t("Awaiting your choice")}
            </p>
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
                disabled={!answer || saving}
                onClick={() => change.mutate({ granted: false, source })}
              >
                {granted ? t("Withdraw") : t("Decline")}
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
