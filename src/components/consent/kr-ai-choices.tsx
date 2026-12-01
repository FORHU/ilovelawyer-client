"use client";

import { useConsents } from "@/lib/consent/consents";
import { useSetSensitiveInfoMutation } from "@/lib/consent/sensitive-info";
import {
  sensitiveText,
  transferDisclosure,
  transferPublished,
} from "@/lib/consent/kr-ai";

export function KrAiChoices({
  source,
}: {
  source: "settings" | "case_step" | "first_login";
}) {
  const consents = useConsents();
  const sensitive = useSetSensitiveInfoMutation();
  const transfer = useSetSensitiveInfoMutation("OVERSEAS_TRANSFER_AI");
  const choices = [
    {
      title: "민감정보 처리",
      purpose: "SENSITIVE_INFO",
      text: sensitiveText,
      change: sensitive,
      available: true,
    },
    {
      title: "AI 서비스를 위한 개인정보 국외 이전",
      purpose: "OVERSEAS_TRANSFER_AI",
      text: transferPublished
        ? transferDisclosure
        : "AI 수취인과 이전 국가 등 안내를 준비 중입니다. 현재 국외 이전에 동의할 수 없습니다.",
      change: transfer,
      available: transferPublished,
    },
  ];
  return (
    <div className="grid gap-4">
      {choices.map(({ title, purpose, text, change, available }) => {
        const answer = consents.data?.find((c) => c.purpose === purpose);
        const granted = answer?.status === "granted" && !answer.outdated;
        return (
          <fieldset key={purpose} className="grid gap-2 rounded border p-3">
            <legend>{title}</legend>
            <p>{text}</p>
            <p role="status">
              {granted
                ? "동의함"
                : answer?.status === "withdrawn"
                  ? "거부 또는 철회함"
                  : "동의 대기 중"}
            </p>
            <div className="flex gap-4">
              <button
                type="button"
                disabled={!answer || !available || granted || change.isPending}
                onClick={() => change.mutate({ granted: true, source })}
              >
                동의
              </button>
              <button
                type="button"
                disabled={!answer || change.isPending}
                onClick={() => change.mutate({ granted: false, source })}
              >
                {granted ? "철회" : "거부"}
              </button>
            </div>
            {change.isError && (
              <p role="alert">저장하지 못했습니다. 다시 시도하세요.</p>
            )}
          </fieldset>
        );
      })}
      <a className="underline" href="/privacy" target="_blank" rel="noreferrer">
        개인정보처리방침
      </a>
    </div>
  );
}
