import { describe, expect, it } from "vitest";
import { caseRegion, pickableRegion, regionFields, regionLabel } from "../types";
import { guessRegion } from "../cases/use-intake-chat";

// "Which part of the UK?" offers only the UK's three parts: "Outside the UK" was taken out, as there
// are no lawyers outside the UK to take the case.
describe("a case's part of the UK", () => {
  it("is one of the three, or nothing picked yet, also on an older case marked outside the UK", () => {
    expect(caseRegion({ ukJurisdiction: "Scotland", outsideUk: false })).toBe("Scotland");
    expect(caseRegion({ ukJurisdiction: null, outsideUk: false })).toBe("");
    expect(caseRegion({ ukJurisdiction: null, outsideUk: true })).toBe("");
  });

  it("still reads an older case marked outside the UK as that", () => {
    expect(regionLabel({ ukJurisdiction: "Northern Ireland", outsideUk: false })).toBe("Northern Ireland");
    expect(regionLabel({ ukJurisdiction: null, outsideUk: true })).toBe("Outside the UK");
    expect(regionLabel({ ukJurisdiction: null, outsideUk: false })).toBe("Not set");
  });

  it("is always sent with outsideUk false, which clears an older outside-the-UK mark", () => {
    expect(regionFields("England and Wales")).toEqual({ ukJurisdiction: "England and Wales", outsideUk: false });
  });

  it("drops a saved draft's Outside the UK, or anything else, so the client picks again", () => {
    expect(pickableRegion("Scotland")).toBe("Scotland");
    expect(pickableRegion("OUTSIDE_UK")).toBe("");
    expect(pickableRegion(undefined)).toBe("");
    expect(pickableRegion("Wales")).toBe("");
  });

  it("isn't read out of the chat as outside the UK", () => {
    expect(guessRegion("I was working abroad")).toBe("");
    expect(guessRegion("It happened outside the UK")).toBe("");
    expect(guessRegion("I work in Glasgow")).toBe("Scotland");
  });
});
