import { describe, expect, it } from "vitest";
import { guideContext, guideQuestions, tourFor, tourForContext } from "../tours";

// The UK site, with the AI chat and lawyers; PH has neither yet (lib/tenant/sites.ts).
const UK = { ai: true, lawyers: true };
const PH = { ai: false, lawyers: false };

describe("guideContext", () => {
  it("tells the pages apart", () => {
    expect(guideContext("/cases", null)).toBe("cases");
    expect(guideContext("/cases/new", null)).toBe("new-case");
    expect(guideContext("/cases/abc", "tab-chat")).toBe("case");
    expect(guideContext("/cases/abc", "tab-lawyer")).toBe("lawyer");
    expect(guideContext("/settings", null)).toBeNull();
  });
});

describe("tourForContext", () => {
  it("runs a tour on cases, New case, a case and the lawyer tab", () => {
    expect(tourForContext("cases", UK)).toBe("T1");
    expect(tourForContext("case", UK)).toBe("T3");
    expect(tourForContext("lawyer", UK)).toBe("T4");
    expect(tourForContext("new-case", UK)).toBe("T5");
    expect(tourForContext(null, UK)).toBeNull();
  });
});

describe("tourFor", () => {
  it("has the stops in the design", () => {
    expect(tourFor("T1", UK).steps).toHaveLength(2);
    expect(tourFor("T3", UK).steps).toHaveLength(4);
    expect(tourFor("T4", UK).steps).toHaveLength(2);
    expect(tourFor("T5", UK).steps).toHaveLength(4);
    expect(tourFor("T5", UK).steps.map((s) => s.target)).toEqual(["chatbox", "mic", "starters", "opt-form"]);
  });

  it("keeps the composer step look-only on a phone", () => {
    expect(tourFor("T3", UK).steps[0].lookOnPhone).toBe(true);
  });
});

describe("guideQuestions", () => {
  it("points each question at a single control", () => {
    const qs = guideQuestions("case", UK);
    expect(qs.map((q) => q.step.target)).toEqual(["tab-docs", "get-lawyer"]);
    expect(guideQuestions("new-case", UK).map((q) => q.step.target)).toEqual(["chatbox", "opt-form"]);
    expect(guideQuestions(null, UK)).toEqual([]);
  });
});

describe("on a site without the AI chat or lawyers", () => {
  it("has no chat tour on New case and no lawyer tour", () => {
    expect(tourForContext("new-case", PH)).toBeNull();
    expect(tourForContext("lawyer", PH)).toBeNull();
    expect(tourForContext("case", PH)).toBe("T3");
  });

  it("tours a case's overview and documents only", () => {
    expect(tourFor("T3", PH).steps.map((s) => s.target)).toEqual(["tab-overview", "tab-docs"]);
    expect(tourFor("T1", PH).steps.map((s) => s.target)).toEqual(["new-case", "guide"]);
    expect(guideQuestions("case", PH).map((q) => q.step.target)).toEqual(["tab-docs"]);
    expect(guideQuestions("new-case", PH)).toEqual([]);
  });
});

describe("credits", () => {
  it("are never mentioned, in a tour or a guide question (no site has them)", () => {
    expect(tourFor("T1", UK).steps.map((s) => s.target)).toEqual(["new-case", "guide"]);
    expect(tourFor("T3", UK).steps.map((s) => s.target)).toEqual(["composer", "tab-overview", "tab-docs", "get-lawyer"]);
    expect(guideQuestions("cases", UK).map((q) => q.step.target)).toEqual(["new-case"]);
    expect(guideQuestions("case", UK).map((q) => q.step.target)).toEqual(["tab-docs", "get-lawyer"]);
  });
});
