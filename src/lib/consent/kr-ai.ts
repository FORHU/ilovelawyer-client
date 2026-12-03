import { API_URL } from "@/lib/api/config";
import type { ConsentState } from "./consents";

export interface KrAiTransferNotice {
  version: string;
  en: string;
  ko: string;
}

export const krAiNoticeKey = ["kr-ai-transfer-notice"] as const;

export async function fetchKrAiTransferNotice(): Promise<KrAiTransferNotice | null> {
  const response = await fetch(`${API_URL}/api/client/kr-ai-transfer-notice`, { cache: "no-store" });
  if (!response.ok) throw new Error("Could not load the AI transfer notice.");
  return response.json();
}

export function krStoryConsentsGranted(list: ConsentState[] | undefined, notice?: KrAiTransferNotice | null) {
  return !!notice && ["SENSITIVE_INFO", "OVERSEAS_TRANSFER_AI"].every((purpose) =>
    list?.some((entry) =>
      entry.purpose === purpose && entry.status === "granted" && !entry.outdated &&
      (purpose !== "OVERSEAS_TRANSFER_AI" || entry.version === notice.version),
    ),
  );
}

export function krEvidenceAiAllowed(list: ConsentState[] | undefined, notice?: KrAiTransferNotice | null) {
  return krStoryConsentsGranted(list, notice) &&
    !!list?.some(entry => entry.purpose === "AI_PROCESSING" && entry.status === "granted" && !entry.outdated);
}

export function krAiNoticePending(site: string, notice?: KrAiTransferNotice | null): boolean {
  return site === "KR" && !notice;
}
