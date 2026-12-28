import { describe, expect, it } from "vitest";
import { buildBriefing, greetingPart, needsYouCount } from "../briefing";
import type { CaseMapItem } from "../case-map";

const NOW = new Date("2026-12-16T09:00:00.000Z");

function item(over: Partial<CaseMapItem>): CaseMapItem {
  return {
    id: "doc:x",
    kind: "doc",
    title: "A document",
    date: null,
    addedAt: "2026-12-01T00:00:00.000Z",
    status: "seen",
    source: "upload",
    people: [],
    parts: 1,
    quote: null,
    documentId: null,
    ...over,
  };
}

const date = (id: string, day: string, title = id) => item({ id: `date:${id}`, kind: "date", title, date: `${day}T00:00:00.000Z`, status: "need" });
const missing = (id: string, addedAt: string | null) => item({ id: `missing:${id}`, kind: "missing", title: id, status: "missing", addedAt });
const fresh = (id: string, addedAt: string) => item({ id: `doc:${id}`, kind: "doc", title: id, status: "new", addedAt, documentId: id });

describe("today's briefing", () => {
  it("dates due in the next 7 days come first, soonest first", () => {
    const steps = buildBriefing([date("hearing", "2026-12-22"), date("reply", "2026-12-18"), missing("lease", null)], NOW, 5, "UTC");
    expect(steps.slice(0, 2)).toEqual([
      { itemId: "date:reply", kind: "due", title: "reply", days: 2 },
      { itemId: "date:hearing", kind: "due", title: "hearing", days: 6 },
    ]);
  });

  it("a date due today is 0 days away, and dates past or more than 7 days out are left out", () => {
    const steps = buildBriefing([date("today", "2026-12-16"), date("past", "2026-12-10"), date("far", "2026-12-24")], NOW, 5, "UTC");
    expect(steps).toEqual([{ itemId: "date:today", kind: "due", title: "today", days: 0 }]);
  });

  it("then open missing items, oldest added first", () => {
    const steps = buildBriefing([missing("late", "2026-12-10T00:00:00.000Z"), missing("unknown", null), missing("early", "2026-12-02T00:00:00.000Z"), date("d", "2026-12-17")], NOW, 5, "UTC");
    expect(steps.map((s) => [s.kind, s.title])).toEqual([
      ["due", "d"],
      ["missing", "early"],
      ["missing", "late"],
      ["missing", "unknown"],
    ]);
    expect(steps[1].days).toBeNull();
  });

  it("then new items, newest first", () => {
    const steps = buildBriefing([fresh("old", "2026-12-14T00:00:00.000Z"), fresh("newest", "2026-12-16T08:00:00.000Z"), missing("m", null)], NOW, 5, "UTC");
    expect(steps.map((s) => [s.kind, s.itemId])).toEqual([
      ["missing", "missing:m"],
      ["new", "newest"],
      ["new", "old"],
    ]);
  });

  it("a step points at the item's node: a document by its id", () => {
    expect(buildBriefing([fresh("d1", "2026-12-15T00:00:00.000Z")], NOW, 5, "UTC")[0].itemId).toBe("d1");
  });

  it("never more than 5 steps", () => {
    const items = Array.from({ length: 9 }, (_, i) => missing(`m${i}`, `2026-12-0${i + 1}T00:00:00.000Z`));
    expect(buildBriefing(items, NOW, undefined, "UTC")).toHaveLength(5);
    expect(buildBriefing(items, NOW, 3, "UTC")).toHaveLength(3);
  });

  it("an empty case gives no steps and needsYouCount 0", () => {
    expect(buildBriefing([], NOW, 5, "UTC")).toEqual([]);
    expect(needsYouCount([], NOW, "UTC")).toBe(0);
  });

  it("dates without a day give no steps", () => {
    expect(buildBriefing([item({ id: "date:n", kind: "date", date: null, status: "none" })], NOW, 5, "UTC")).toEqual([]);
  });

  it("on a quiet day still plays: dates coming up, soonest first, then the latest items added", () => {
    const later = item({ id: "date:hearing", kind: "date", title: "hearing", date: "2027-01-20T00:00:00.000Z", status: "none" });
    const soon = item({ id: "date:tenancy", kind: "date", title: "tenancy", date: "2026-12-30T00:00:00.000Z", status: "none" });
    const past = item({ id: "date:old", kind: "date", title: "old", date: "2026-01-01T00:00:00.000Z", status: "none" });
    const older = item({ id: "doc:a", title: "a", addedAt: "2026-12-01T00:00:00.000Z", documentId: "a" });
    const newer = item({ id: "doc:b", title: "b", addedAt: "2026-12-10T00:00:00.000Z", documentId: "b" });
    expect(buildBriefing([older, later, newer, past, soon], NOW, 5, "UTC")).toEqual([
      { itemId: "date:tenancy", kind: "upcoming", title: "tenancy", days: 14 },
      { itemId: "date:hearing", kind: "upcoming", title: "hearing", days: 35 },
      { itemId: "b", kind: "recent", title: "b", days: null },
      { itemId: "a", kind: "recent", title: "a", days: null },
    ]);
    // Anything that needs the client comes instead.
    expect(buildBriefing([older, soon, missing("m", null)], NOW, 5, "UTC").map((s) => s.kind)).toEqual(["missing"]);
  });

  it("needsYouCount counts dates due this week and missing items, not new ones", () => {
    expect(needsYouCount([date("a", "2026-12-18"), date("far", "2026-12-30"), missing("m", null), fresh("n", "2026-12-15T00:00:00.000Z")], NOW, "UTC")).toBe(2);
  });

  it("goes by the map's own marks when given: an item kept new for this visit stays a new step", () => {
    const reloaded = item({ id: "doc:up", title: "up", status: "seen", addedAt: "2026-12-16T08:00:00.000Z", documentId: "up" });
    expect(buildBriefing([reloaded], NOW, 5, "UTC").map((s) => s.kind)).toEqual(["recent"]);
    const statusOf = new Map([["up", "new" as const]]);
    expect(buildBriefing([reloaded], NOW, 5, "UTC", statusOf)).toEqual([{ itemId: "up", kind: "new", title: "up", days: null }]);
  });

  it("a date counts as due only while it needs the client, as the map's Needs you filter has it", () => {
    const settled = item({ id: "date:s", kind: "date", title: "s", date: "2026-12-18T00:00:00.000Z", status: "none" });
    expect(buildBriefing([settled], NOW, 5, "UTC").map((s) => s.kind)).toEqual(["upcoming"]);
    expect(needsYouCount([settled, missing("m", null)], NOW, "UTC")).toBe(1);
  });

  it("greetingPart: 04:59 gives evening, 05:00 morning, 12:00 afternoon, 18:00 evening", () => {
    const at = (h: number, m: number) => new Date(2026, 11, 16, h, m);
    expect(greetingPart(at(4, 59))).toBe("evening");
    expect(greetingPart(at(5, 0))).toBe("morning");
    expect(greetingPart(at(11, 59))).toBe("morning");
    expect(greetingPart(at(12, 0))).toBe("afternoon");
    expect(greetingPart(at(17, 59))).toBe("afternoon");
    expect(greetingPart(at(18, 0))).toBe("evening");
  });
});
