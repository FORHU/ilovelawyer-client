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
  const consent = await import("@/lib/consent/kr-ai");
  const { koreanPrivacyInformation } = await import("../privacy-kr");
  expect(consent.transferPublished).toBe(true);
  expect(JSON.stringify(koreanPrivacyInformation("ko").sections)).toContain(
    consent.transferDisclosure,
  );
});
