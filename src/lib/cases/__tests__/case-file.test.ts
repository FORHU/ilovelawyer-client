import { describe, expect, it } from "vitest";
import { caseFileOf, withSeparators } from "../case-file";
import type { IntakeFormFields } from "@/lib/types";

const fields = (over: Partial<IntakeFormFields> = {}): IntakeFormFields => ({
  parties: [],
  witnesses: [],
  typeOfAction: [],
  venue: null,
  timeline: [],
  clientGoals: [],
  relationship: [],
  roleAndTerms: [],
  reasonGiven: [],
  missing: [],
  ...over,
});

const current = (id: string) => ({ id, detail: id.split(".")[0] as never, question: "?", why: "", chips: [], followUp: id.includes(".") });

describe("caseFileOf", () => {
  it("preserves the incident town on a matching region correction and honours clearing it", () => {
    const place = { where: "Cardiff", ukJurisdiction: "England and Wales" as const };
    const rows = (value: string) => caseFileOf({ history: [], current: null, correctedDetails: { place: value } }, fields(), place);
    expect(rows("England and Wales")[0]?.value).toBe("Cardiff, England and Wales");
    expect(rows("Edinburgh")[0]?.value).toBe("Edinburgh");
    expect(rows("")).toHaveLength(0);
  });

  it("shows the reading's worded facts once it is up to date, and the newer answer while it is behind (#879)", () => {
    const said = "he actually kept £385, not £350.";
    const draft = fields({
      roleAndTerms: [{ id: "kept", text: said, display: "The landlord kept £385 of the deposit.", sources: [] }],
      reasonGiven: [
        { id: "a", text: "cleaning and a scuffed wall", display: "The landlord cited cleaning and a scuffed wall.", sources: [] },
        { id: "b", text: "for cleaning and a scuffed wall", display: "The landlord cited cleaning and a scuffed wall.", sources: [] },
      ],
      currentStatus: [{ id: "scheme", text: "The receipt doesn't name a scheme, so I can't tell.", sources: [] }],
    });
    const answers = { history: [{ id: "status", question: "?", why: "", answer: "The receipt doesn't name a scheme, so I can't tell.", value: "The client does not know which scheme holds the deposit.", skipped: false }],
      current: null, correctedDetails: { terms: "£385 kept from the deposit" } };
    const values = (fieldsCurrent: boolean) => Object.fromEntries(caseFileOf(answers as never, draft, undefined, true, fieldsCurrent).map((r) => [r.detail, r.value]));
    expect(values(true)).toEqual({
      terms: "The landlord kept £385 of the deposit.",
      reasonGiven: "The landlord cited cleaning and a scuffed wall.",
      // An older reading without a worded fact still shows what it has.
      status: "The receipt doesn't name a scheme, so I can't tell.",
    });
    expect(values(false)).toEqual({
      terms: "£385 kept from the deposit",
      reasonGiven: "The landlord cited cleaning and a scuffed wall.",
      status: "The client does not know which scheme holds the deposit.",
    });
  });

  it("shows a reported offer before any follow-up and prefers the later correction", () => {
    const offer = "They offered £200. I haven't received anything.";
    const draft = fields({ currentStatus: [{ id: "offer", text: offer, sources: [] }] });
    expect(caseFileOf(null, draft)).toEqual([{ detail: "status", label: "Where things stand", value: offer, state: "filled" }]);
    const later = { history: [], current: null, correctedDetails: { status: "They have since paid £150." } };
    expect(caseFileOf(later, draft).map((r) => r.value)).toEqual(["They have since paid £150."]);
  });

  it.each([["Leeds", true, "Leeds, England and Wales"], ["대전", false, "대전"], ["Cebu City", false, "Cebu City"]])(
    "shows the saved place %s when an old transcript misfiled a correction as a location",
    (where, regionQuestion, expected) => {
      const history = [{ id: "place", question: "Where?", why: "", answer: "The supplier is Delta.", skipped: false }];
      const rows = caseFileOf({ history, current: null }, fields(), { where: String(where), ukJurisdiction: "England and Wales" }, Boolean(regionQuestion));
      expect(rows.find((r) => r.detail === "place")?.value).toBe(expected);
    },
  );
  it("shows the town recorded from the opening story on the first question and after reopening", () => {
    const place = { where: "Leeds", ukJurisdiction: "England and Wales" as const };
    const rows = caseFileOf({ history: [], current: current("terms") }, fields(), place);
    expect(rows.find((r) => r.detail === "place")).toMatchObject({ value: "Leeds, England and Wales", state: "filled" });
    expect(caseFileOf(null, null, place)).toContainEqual(rows.find((r) => r.detail === "place"));
  });

  it("shows a known town while intake asks for the missing region", () => {
    const incidentTown = { id: "m1", text: "Newport", sources: [] };
    const rows = caseFileOf({ history: [], current: current("place") }, fields({ incidentTown }));
    expect(rows).toContainEqual({ detail: "place", label: "Where", value: "Newport", state: "filled" });
  });

  it("keeps the saved region when an earlier story places the incident in another region", () => {
    const incidentTown = { id: "m1", text: "Stirling", ukJurisdiction: "Scotland" as const, sources: [] };
    const rows = caseFileOf(null, fields({ incidentTown }), { where: "", ukJurisdiction: "Northern Ireland" });
    expect(rows).toContainEqual({ detail: "place", label: "Where", value: "Northern Ireland", state: "filled" });
  });

  it("does not count the client, a witness, or an unclassified participant as an opponent", () => {
    const person = { id: "p", name: "Priya", text: "", role: "tenant", sources: [] };
    expect(caseFileOf(null, fields({ parties: [person, { ...person, name: "Sam", kind: "witness" }, { ...person, kind: "client" }] }))).toEqual([]);
  });
  it("keeps Priya's correction in the thread while showing the corrected opponent and open location", () => {
    const questions = {
      history: [{ id: "place", question: "Where?", why: "", answer: "I am Priya. I am not the other side.", value: null, skipped: false }],
      current: current("place"),
      correctedDetails: { otherSide: "Mr Whitfield" },
    };
    expect(caseFileOf(questions, fields()).map((r) => [r.detail, r.value, r.state])).toEqual([
      ["otherSide", "Mr Whitfield", "filled"], ["place", null, "asking"],
    ]);
  });

  it("shows an answer as soon as it's given, in the client's words", () => {
    const rows = caseFileOf(
      { history: [{ id: "otherSide", question: "Who?", why: "", answer: "ABC Corporation", skipped: false }], current: current("reasonGiven") },
      fields(),
    );
    expect(rows).toEqual([
      { detail: "otherSide", label: "The other side", value: "ABC Corporation", state: "filled" },
      { detail: "reasonGiven", label: "Reason given", value: null, state: "asking" },
    ]);
  });

  it("joins a detail's follow-up to its answer", () => {
    const rows = caseFileOf(
      {
        history: [
          { id: "terms", question: "Your job?", why: "", answer: "Driver", skipped: false },
          { id: "terms.followUp", question: "Pay?", why: "", answer: "₩3,000,000 a month", skipped: false },
        ],
        current: null,
      },
      null,
    );
    expect(rows).toEqual([{ detail: "terms", label: "Terms and amounts", value: "Driver · ₩3,000,000 a month", state: "filled" }]);
  });

  it("separates the thousands of an amount typed bare, and only after a currency sign", () => {
    expect(withSeparators("₩3000000 a month since 2019", "en")).toBe("₩3,000,000 a month since 2019");
    expect(withSeparators("₱ 25000", "en")).toBe("₱25,000");
    expect(withSeparators("£1,200 already set", "en")).toBe("£1,200 already set");
    expect(withSeparators("Room 1204, 2019", "en")).toBe("Room 1204, 2019");
  });

  it("shows the relationship, location and goal supplied in the opening story", () => {
    const item = (text: string) => ({ id: text, text, sources: [] });
    const rows = caseFileOf(null, fields({ relationship: [item("The client was an employee of ABC Corp.")], clientGoals: [item("The client wants pay.")], venue: "Manila" }));
    expect(rows.map((r) => [r.detail, r.value])).toEqual([
      ["relationship", "The client was an employee of ABC Corp."], ["place", "Manila"], ["goal", "The client wants pay."],
    ]);
  });

  it("names the same company once when the chat and a contract spell it differently", () => {
    const org = (name: string) => ({ id: name, text: "", sources: [], name, role: "the employer", kind: "opponent" as const });
    const witness = (name: string) => ({ id: name, text: "", sources: [], name, role: "a witness", kind: "witness" as const });
    const value = (f: Partial<IntakeFormFields>) => caseFileOf(null, fields(f)).find((r) => r.detail === "otherSide" || r.detail === "witnesses")?.value;
    const both = [org("Hanbit Logistics"), org("Hanbit Logistics Co., Ltd."), org("Han Tae-sik")];
    expect(value({ opponents: both })).toBe("Hanbit Logistics Co., Ltd., Han Tae-sik");
    expect(value({ parties: both })).toBe("Hanbit Logistics Co., Ltd., Han Tae-sik");
    expect(value({ witnesses: [witness("Kim Min-ho"), witness("Kim Min-ho")] })).toBe("Kim Min-ho");
  });

  it("fills what the story already told, and marks a skipped detail", () => {
    const rows = caseFileOf(
      { history: [{ id: "witnesses", question: "Anyone saw?", why: "", answer: null, skipped: true }], current: null },
      fields({ parties: [{ id: "p", text: "", sources: [], name: "Acme Logistics", role: "the employer", kind: "opponent" }], venue: "Seoul" }),
    );
    expect(rows.map((r) => [r.detail, r.value, r.state])).toEqual([
      ["otherSide", "Acme Logistics", "filled"],
      ["place", "Seoul", "filled"],
      ["witnesses", null, "skipped"],
    ]);
  });

  it("lists nothing before anything is known", () => {
    expect(caseFileOf(null, null)).toEqual([]);
    expect(caseFileOf({ history: [], current: null }, fields())).toEqual([]);
  });
});
