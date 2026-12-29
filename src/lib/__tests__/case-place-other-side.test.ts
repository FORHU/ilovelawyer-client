import { describe, expect, it } from "vitest";
import { otherPartyNames, placeLabel } from "../types";

// #928: the case header names the region the client gave, not the town, and the case list names
// the other side the overview found when nobody was entered on the case.
describe("where a case is, in its header", () => {
  it("names the part of the UK before the town", () => {
    expect(placeLabel({ ukJurisdiction: "Scotland", outsideUk: false, where: "Glasgow" })).toBe("Scotland");
    expect(placeLabel({ ukJurisdiction: null, outsideUk: false, where: "Glasgow" })).toBe("Glasgow");
    expect(placeLabel({ ukJurisdiction: null, outsideUk: false, where: "" })).toBe("Not set");
    expect(placeLabel({ ukJurisdiction: null, outsideUk: true, where: "" })).toBe("Outside the UK");
  });

  it("names the region the client gave off the UK site, before the town", () => {
    expect(placeLabel({ ukJurisdiction: null, outsideUk: false, where: "Antipolo City, Rizal", region: "Rizal" })).toBe("Rizal");
    expect(placeLabel({ ukJurisdiction: null, outsideUk: false, where: "수원", region: "경기도" })).toBe("경기도");
    expect(placeLabel({ ukJurisdiction: null, outsideUk: false, where: "", region: "Seoul" })).toBe("Seoul");
    expect(placeLabel({ ukJurisdiction: null, outsideUk: false, where: "Antipolo City", region: null })).toBe("Antipolo City");
  });
});

describe("the other side, on the case list", () => {
  it("is who was entered on the case, or else who the overview names", () => {
    const entered = [{ id: "p1", name: "Seo Dong-jin", role: "Opposing party" as const }];
    expect(otherPartyNames({ others: entered, otherSide: ["Reverb Commerce"] })).toEqual(["Seo Dong-jin"]);
    expect(otherPartyNames({ others: [], otherSide: ["Reverb Commerce Co., Ltd.", "Seo Dong-jin"] })).toEqual(["Reverb Commerce Co., Ltd.", "Seo Dong-jin"]);
    expect(otherPartyNames({ others: [] })).toEqual([]);
  });
});
