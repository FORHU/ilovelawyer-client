import type { ConsentState } from "./consents";

export function krStoryConsentsGranted(list: ConsentState[] | undefined) {
  return ["SENSITIVE_INFO", "OVERSEAS_TRANSFER_AI"].every((purpose) =>
    list?.some((entry) => entry.purpose === purpose && entry.status === "granted" && !entry.outdated),
  );
}

// Publish the same approved disclosure in the privacy notice and in the consent form.
export const transferVersion = "kr-ai-transfer-2026-12-v1";
export const transferDisclosure =
  process.env.NEXT_PUBLIC_KR_AI_TRANSFER_DISCLOSURE_KO?.trim();
export const transferPublished =
  process.env.NEXT_PUBLIC_KR_AI_TRANSFER_VERSION === transferVersion &&
  !!transferDisclosure;

export function krAiNoticePending(site: string): boolean {
  return site === "KR" && !transferPublished;
}
