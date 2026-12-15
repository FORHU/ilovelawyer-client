import { describe, it, expect } from "vitest";
import { caseBasics } from "../basics";

const empty = { people: [], timeline: [], goals: [], summary: null };
const bare = { areas: [], ukJurisdiction: null, others: [], notes: "" };
const met = (b: ReturnType<typeof caseBasics>) => b.filter((x) => x.met).map((x) => x.key);

describe("caseBasics", () => {
  it("has five basics, none met for a bare case", () => {
    const b = caseBasics(bare, empty);
    expect(b).toHaveLength(5);
    expect(met(b)).toEqual([]);
  });

  it("takes the problem, place and other side from the case form", () => {
    const b = caseBasics({ ...bare, areas: [{ code: "EMPLOYMENT" }] as never, ukJurisdiction: "England and Wales" as never, others: [{ id: "p1", name: "Harlow", role: "Opposing party" }] }, empty);
    expect(met(b)).toEqual(["problem", "where", "other-side"]);
  });

  it("counts only one of the UK's three parts as answered: not one nobody has given (#973), nor an older outside-the-UK mark", () => {
    expect(met(caseBasics({ ...bare, outsideUk: true }, empty))).toEqual([]);
    expect(met(caseBasics({ ...bare, outsideUk: false }, empty))).toEqual([]);
    expect(met(caseBasics({ ...bare, ukJurisdiction: "Scotland" as never }, empty))).toEqual(["where"]);
  });

  it("counts what happened and what you want from the form's notes", () => {
    const b = caseBasics({ ...bare, notes: "What happened: sacked\n\nWhat I want: my job back" }, empty);
    expect(met(b)).toEqual(["what-happened", "what-you-want"]);
  });

  it("counts them from the overview too", () => {
    const b = caseBasics(bare, { ...empty, timeline: [{}] as never, goals: [{}] as never, people: [{ kind: "opponent" }] as never });
    expect(met(b)).toEqual(["other-side", "what-happened", "what-you-want"]);
  });
});
