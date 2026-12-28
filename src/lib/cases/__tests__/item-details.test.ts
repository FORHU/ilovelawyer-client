import { describe, expect, it } from "vitest";
import type { EntityType } from "../../documents/graph";
import type { CaseDocument } from "../../types";
import type { CaseMapItem } from "../case-map";
import type { EvidenceSuggestion } from "../evidence";
import type { SavedEvent } from "../timeline-events";
import { itemDetails, keyFacts, plainFacts } from "../item-details";

function item(id: string, over: Partial<CaseMapItem> = {}): CaseMapItem {
  const [kind, raw] = id.split(":") as [CaseMapItem["kind"], string];
  return {
    id,
    kind,
    title: raw,
    date: "2026-12-01T00:00:00.000Z",
    addedAt: "2026-12-01T00:00:00.000Z",
    status: "none",
    source: "upload",
    people: [],
    parts: 0,
    quote: null,
    documentId: kind === "doc" || kind === "photo" ? raw : null,
    ...over,
  };
}

const entity = (type: EntityType, name: string) => ({ type, name });

function doc(over: Partial<CaseDocument> = {}): CaseDocument {
  return { id: "d1", name: "Lease.pdf", status: "READY", size: 10, uploadedAt: "2026-12-01T00:00:00.000Z", createdAt: "2026-12-01T00:00:00.000Z", ...over };
}

describe("keyFacts", () => {
  it("keyFacts keeps the order AMOUNT, DATE, PERSON, ORGANIZATION, ADDRESS, LAW_OR_CLAUSE", () => {
    const facts = keyFacts([
      entity("LAW_OR_CLAUSE", "Housing Act 1988"),
      entity("EVENT", "Move in"),
      entity("ADDRESS", "4 Elm Road"),
      entity("PERSON", "Sam Patel"),
      entity("ORGANIZATION", "Elm Lettings"),
      entity("DATE", "1 March 2026"),
      entity("AMOUNT", "£1,200"),
    ]);
    expect(facts.map((f) => f.label)).toEqual(["AMOUNT", "DATE", "PERSON", "ORGANIZATION", "ADDRESS", "LAW_OR_CLAUSE"]);
    expect(facts[0]).toEqual({ label: "AMOUNT", value: "£1,200" });
  });

  it("keyFacts drops duplicates and stops at 6", () => {
    const facts = keyFacts([
      entity("AMOUNT", "£1,200"),
      entity("AMOUNT", " £1,200 "),
      entity("PERSON", "Sam Patel"),
      entity("PERSON", "sam patel"),
      entity("PERSON", "Ana Cruz"),
      entity("PERSON", "Lee Wong"),
      entity("PERSON", "Mo Ali"),
      entity("PERSON", "Jo Kim"),
      entity("PERSON", "Ty Ross"),
    ]);
    expect(facts).toHaveLength(6);
    expect(facts.map((f) => f.value)).toEqual(["£1,200", "Sam Patel", "Ana Cruz", "Lee Wong", "Mo Ali", "Jo Kim"]);
  });
});

describe("itemDetails", () => {
  it("a document with a note returns it as summary", () => {
    const details = itemDetails(item("doc:d1"), { document: doc({ note: "The tenancy agreement for 4 Elm Road.", noteBy: "AI" }), entities: [entity("AMOUNT", "£1,200")] });
    expect(details).toEqual({ summary: "The tenancy agreement for 4 Elm Road.", reading: false, facts: [{ label: "AMOUNT", value: "£1,200" }], linkedDocumentIds: [] });
  });

  it("a document with no note yet is reading", () => {
    expect(itemDetails(item("doc:d1"), { document: doc({ status: "PENDING" }) })).toMatchObject({ summary: null, reading: true });
    expect(itemDetails(item("doc:d1"), { document: doc({ note: null, noteBy: null }) })).toMatchObject({ summary: null, reading: true });
    // The AI read it and had nothing to say: not still reading.
    expect(itemDetails(item("doc:d1"), { document: doc({ note: null, noteBy: "AI" }) })).toMatchObject({ summary: null, reading: false });
  });

  it("a read document whose note never came stops reading once the wait is over", () => {
    const uploadedAt = "2026-12-16T08:00:00.000Z";
    const document = doc({ note: null, noteBy: null, uploadedAt });
    // Just uploaded: its note may still come.
    expect(itemDetails(item("doc:d1"), { document, at: Date.parse(uploadedAt) + 60_000 })).toMatchObject({ reading: true });
    // A day later it won't: no spinner.
    expect(itemDetails(item("doc:d1"), { document, at: Date.parse(uploadedAt) + 86_400_000 })).toMatchObject({ summary: null, reading: false });
    // Still being read stays reading, however long.
    expect(itemDetails(item("doc:d1"), { document: doc({ status: "PENDING", uploadedAt }), at: Date.parse(uploadedAt) + 86_400_000 })).toMatchObject({ reading: true });
  });

  it("a missing item takes its why and where to find it from the evidence suggestion", () => {
    const suggestion: EvidenceSuggestion = { id: "m1", title: "Deposit receipt", why: "It shows you paid the deposit.", source: "email", state: "OPEN", documentId: null };
    expect(itemDetails(item("missing:m1", { quote: "Short quote" }), { suggestion })).toEqual({
      summary: "It shows you paid the deposit.",
      reading: false,
      facts: [{ label: "WHERE", value: "email" }],
      linkedDocumentIds: [],
    });
  });

  it("a missing item the evidence query has not loaded falls back to the map's quote", () => {
    expect(itemDetails(item("missing:m1", { quote: "Proof you paid." }), {})).toEqual({ summary: "Proof you paid.", reading: false, facts: [], linkedDocumentIds: [] });
  });

  it("a date takes its explanation and its linked documents", () => {
    const event: SavedEvent = {
      id: "e1",
      revision: 1,
      origin: "CLIENT",
      intakeItemId: null,
      title: "Hearing",
      explanation: "The first hearing at the county court.",
      people: [],
      date: "2026-12-20",
      datePrecision: "DAY",
      approximate: false,
      disputed: false,
      links: [
        { kind: "DOCUMENT", itemId: "d1" },
        { kind: "REFERENCE", itemId: "r1" },
        { kind: "DOCUMENT", itemId: "d2" },
      ],
    };
    expect(itemDetails(item("date:e1"), { event })).toEqual({ summary: "The first hearing at the county court.", reading: false, facts: [], linkedDocumentIds: ["d1", "d2"] });
    expect(itemDetails(item("date:e1", { quote: "Hearing day" }), {})).toMatchObject({ summary: "Hearing day", linkedDocumentIds: [] });
  });
});

describe("plainFacts", () => {
  it("takes the first date, up to two amounts and three names", () => {
    expect(
      plainFacts([
        { label: "AMOUNT", value: "£1,200" },
        { label: "AMOUNT", value: "£350" },
        { label: "AMOUNT", value: "£5" },
        { label: "DATE", value: "1 Mar 2025" },
        { label: "DATE", value: "20 March 2026" },
        { label: "PERSON", value: "Priya Shah" },
        { label: "ORGANIZATION", value: "Prescott Lettings" },
        { label: "ADDRESS", value: "12 Elm Road" },
      ]),
    ).toEqual({ date: "1 Mar 2025", amounts: ["£1,200", "£350"], names: ["Priya Shah", "Prescott Lettings"] });
  });

  it("gives null when there's nothing to say", () => {
    expect(plainFacts([])).toBeNull();
    expect(plainFacts([{ label: "ADDRESS", value: "12 Elm Road" }])).toBeNull();
  });
});
