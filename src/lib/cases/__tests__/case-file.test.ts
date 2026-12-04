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
    expect(rows).toEqual([{ detail: "terms", label: "Your role and pay", value: "Driver · ₩3,000,000 a month", state: "filled" }]);
  });

  it("separates the thousands of an amount typed bare, and only after a currency sign", () => {
    expect(withSeparators("₩3000000 a month since 2019", "en")).toBe("₩3,000,000 a month since 2019");
    expect(withSeparators("₱ 25000", "en")).toBe("₱25,000");
    expect(withSeparators("£1,200 already set", "en")).toBe("£1,200 already set");
    expect(withSeparators("Room 1204, 2019", "en")).toBe("Room 1204, 2019");
  });

  it("doesn't say back the intake's lines about the client, only the names and place", () => {
    const item = (text: string) => ({ id: text, text, sources: [] });
    const rows = caseFileOf(null, fields({ relationship: [item("The client was an employee of ABC Corp.")], clientGoals: [item("The client wants pay.")], venue: "Manila" }));
    expect(rows.map((r) => r.detail)).toEqual(["place"]);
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
