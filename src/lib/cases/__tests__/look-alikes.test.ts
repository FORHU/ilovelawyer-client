import { afterEach, describe, expect, it } from "vitest";
import { setCurrentLang, setCurrentLocale } from "@/lib/i18n/translate";
import { lookAlikeLabels } from "../look-alikes";

const c = (id: string, title: string, createdAt: string) => ({ id, title, createdAt });

describe("lookAlikeLabels", () => {
  afterEach(() => {
    setCurrentLang("en");
    setCurrentLocale("en-GB");
  });

  it("says nothing for titles only one case has", () => {
    expect(lookAlikeLabels([c("1", "Deposit", "2026-12-20T12:00:00"), c("2", "Unfair dismissal", "2026-12-20T12:00:00")]).size).toBe(0);
  });

  it("gives the created date of each case sharing a title, whatever its spacing or case", () => {
    const labels = lookAlikeLabels([c("1", "Jeonse deposit", "2026-12-20T12:00:00"), c("2", " jeonse  Deposit", "2026-12-22T12:00:00"), c("3", "Other", "2026-12-22T12:00:00")]);
    expect([...labels]).toEqual([["1", "Created 20 Dec 2026"], ["2", "Created 22 Dec 2026"]]);
  });

  it("adds the time to the ones made on the same day", () => {
    const labels = lookAlikeLabels([c("1", "Deposit", "2026-12-22T10:42:00"), c("2", "Deposit", "2026-12-22T15:05:00"), c("3", "Deposit", "2026-12-20T12:00:00")]);
    expect(labels.get("1")).toContain("10:42");
    expect(labels.get("2")).toContain("15:05");
    expect(labels.get("3")).toBe("Created 20 Dec 2026");
  });

  it("goes down to the second for ones made in the same minute", () => {
    const labels = lookAlikeLabels([c("1", "Deposit", "2026-12-22T10:42:05"), c("2", "Deposit", "2026-12-22T10:42:40")]);
    expect(labels.get("1")).toContain("10:42:05");
    expect(labels.get("2")).toContain("10:42:40");
  });

  it("is in Korean on a Korean page", () => {
    setCurrentLang("ko");
    setCurrentLocale("ko-KR");
    expect(lookAlikeLabels([c("1", "보증금", "2026-12-20T12:00:00"), c("2", "보증금", "2026-12-22T12:00:00")]).get("1")).toBe("2026년 12월 20일 생성");
    expect(lookAlikeLabels([c("1", "보증금", "2026-12-22T10:42:05"), c("2", "보증금", "2026-12-22T10:42:40")]).get("1")).toMatch(/^12월 22일 .*10:42:05 생성$/);
  });
});
