import { expect, it } from "vitest";
import { krAiNoticePending } from "@/lib/consent/kr-ai";
import { koreanPrivacyInformation } from "../privacy-kr";

it("shows each published translation on the privacy page", () => {
  const notice = { version: "v1", en: "English recipient details", ko: "테스트 수취인" };
  expect(krAiNoticePending("KR", notice)).toBe(false);
  expect(JSON.stringify(koreanPrivacyInformation("ko", notice).sections)).toContain(notice.ko);
  const english = JSON.stringify(koreanPrivacyInformation("en", notice).sections);
  expect(english).toContain(notice.en);
  expect(english).not.toContain(notice.ko);
});

it("identifies KR as awaiting publication without affecting UK or PH", () => {
  expect(krAiNoticePending("KR")).toBe(true);
  expect(krAiNoticePending("UK")).toBe(false);
  expect(krAiNoticePending("PH")).toBe(false);
});
