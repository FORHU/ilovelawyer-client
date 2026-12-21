import { describe, expect, it } from "vitest";
import { cardContent } from "../card-content";
import type { CaseMapItem } from "../case-map";

const NOW = new Date("2026-12-16T09:00:00.000Z");

function item(over: Partial<CaseMapItem>): CaseMapItem {
  return {
    id: "date:d1",
    kind: "date",
    title: "Hearing",
    date: "2026-12-22T00:00:00.000Z",
    addedAt: "2026-12-01T00:00:00.000Z",
    status: "none",
    source: "intake",
    people: [],
    parts: 0,
    quote: null,
    documentId: null,
    ...over,
  };
}

describe("card content", () => {
  it("a date 6 days away reads 6 days left and tone due", () => {
    const card = cardContent(item({ status: "need" }), NOW, "UTC");
    expect(card.daysLeft).toBe(6);
    expect(card.tone).toBe("due");
  });

  it("a date today reads Today", () => {
    expect(cardContent(item({ date: "2026-12-16T00:00:00.000Z", status: "need" }), NOW, "UTC").daysLeft).toBe(0);
  });

  it("gives no countdown for a past date or an undated item", () => {
    expect(cardContent(item({ date: "2026-12-10T00:00:00.000Z" }), NOW, "UTC").daysLeft).toBeNull();
    expect(cardContent(item({ id: "missing:m1", kind: "missing", date: null, status: "missing" }), NOW, "UTC").daysLeft).toBeNull();
  });

  it("counts days by the viewer's own calendar", () => {
    // 11:00 UTC on the 16th is already 01:00 on the 17th in Kiritimati (UTC+14): the 22nd is 5 days away there.
    const late = new Date("2026-12-16T11:00:00.000Z");
    expect(cardContent(item({}), late, "UTC").daysLeft).toBe(6);
    expect(cardContent(item({}), late, "Pacific/Kiritimati").daysLeft).toBe(5);
  });

  it("a missing item offers Upload it", () => {
    const card = cardContent(item({ id: "missing:m1", kind: "missing", date: null, status: "missing", quote: "The signed lease" }), NOW, "UTC");
    expect(card.tone).toBe("missing");
    expect(card.action).toEqual({ label: "Upload it", kind: "upload" });
    expect(card.quote).toBe("The signed lease");
  });

  it("a lawyer date offers Confirm the date", () => {
    expect(cardContent(item({ source: "lawyer" }), NOW, "UTC").action).toEqual({ label: "Confirm the date", kind: "confirmDate" });
    expect(cardContent(item({ source: "intake" }), NOW, "UTC").action).toBeNull();
  });

  it("a document offers Review it", () => {
    const card = cardContent(item({ id: "doc:a", kind: "doc", documentId: "a", source: "upload", status: "new" }), NOW, "UTC");
    expect(card.action).toEqual({ label: "Review it", kind: "open" });
    expect(card.tone).toBe("plain");
    expect(card.title).toBe("Hearing");
  });
});
