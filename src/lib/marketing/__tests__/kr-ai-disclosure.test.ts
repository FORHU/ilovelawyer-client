import { afterEach, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});
it("publishes the same Korean recipient disclosure in the privacy notice and consent", async () => {
  vi.stubEnv("NEXT_PUBLIC_KR_AI_TRANSFER_VERSION", "kr-ai-transfer-2026-12-v1");
  vi.stubEnv(
    "NEXT_PUBLIC_KR_AI_TRANSFER_DISCLOSURE_KO",
    "테스트 수취인 · 테스트 국가 · 테스트 보유기간",
  );
  vi.stubEnv("NEXT_PUBLIC_KR_AI_TRANSFER_DISCLOSURE_EN", "English recipient details");
  const consent = await import("@/lib/consent/kr-ai");
  const { koreanPrivacyInformation } = await import("../privacy-kr");
  expect(consent.transferPublished).toBe(true);
  expect(consent.krAiNoticePending("KR")).toBe(false);
  expect(JSON.stringify(koreanPrivacyInformation("ko").sections)).toContain(
    consent.transferDisclosureFor("ko"),
  );
  expect(consent.transferDisclosureFor("en")).toBe("English recipient details");
  const english = JSON.stringify(koreanPrivacyInformation("en").sections);
  expect(english).toContain("English recipient details");
  expect(english).not.toContain(consent.transferDisclosureFor("ko"));
});

it("identifies KR as awaiting publication without affecting UK or PH", async () => {
  vi.stubEnv("NEXT_PUBLIC_KR_AI_TRANSFER_VERSION", "pending-publication");
  vi.stubEnv("NEXT_PUBLIC_KR_AI_TRANSFER_DISCLOSURE_KO", "pending");
  const { krAiNoticePending } = await import("@/lib/consent/kr-ai");
  expect(krAiNoticePending("KR")).toBe(true);
  expect(krAiNoticePending("UK")).toBe(false);
  expect(krAiNoticePending("PH")).toBe(false);
});
