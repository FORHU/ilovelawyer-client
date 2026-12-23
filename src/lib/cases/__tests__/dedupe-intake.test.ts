import { describe, it, expect } from "vitest";
import { collapseNearDuplicates, isNearDuplicate, sameTimelineEvent, similarEventWording, withoutNearDuplicates } from "../dedupe-intake";
import type { CaseIntake, IntakeItem, IntakeSource } from "@/lib/types";

const HAD = "The client believes payment was due within 14 days after leaving and says that more than a month had passed without payment.";
const HAS = "The client believes payment was due within 14 days after leaving and says more than a month has passed without payment.";

const chat = (messageId: string): IntakeSource => ({ kind: "CLIENT", messageId, documentId: null, documentName: null, page: null });
const doc = (documentId: string, page: number | null = null): IntakeSource => ({ kind: "DOCUMENT", messageId: null, documentId, documentName: "contract.pdf", page });
const item = (id: string, text: string, sources: IntakeSource[]): IntakeItem => ({ id, text, sources });

describe("isNearDuplicate", () => {
  it("treats the had/has wordings from the ticket as one fact", () => {
    expect(isNearDuplicate(HAD, HAS)).toBe(true);
  });

  it("ignores case, punctuation and spacing", () => {
    expect(isNearDuplicate("Rent is £500 a month.", "  rent is £500   a MONTH ")).toBe(true);
  });

  it("never merges facts that differ by a number or amount", () => {
    const a = "The client says the employer still owes unpaid wages for the last three weeks of work, a total of 500 pounds.";
    const b = "The client says the employer still owes unpaid wages for the last three weeks of work, a total of 600 pounds.";
    expect(isNearDuplicate(a, b)).toBe(false);
    expect(isNearDuplicate(HAD, HAS.replace("14", "28"))).toBe(false);
  });

  it("never merges a statement with its negation", () => {
    expect(isNearDuplicate("The landlord returned the whole deposit to the client after the move out inspection", "The landlord did not returned the whole deposit to the client after the move out inspection")).toBe(false);
  });

  it("keeps different facts apart", () => {
    expect(isNearDuplicate("The client was dismissed on 3 March.", "The client worked nights at a warehouse.")).toBe(false);
  });

  it("works on Korean text", () => {
    expect(isNearDuplicate("고객은 14일 안에 임금이 지급되어야 한다고 믿는다", "고객은 14일 안에 임금이 지급되어야 한다고 믿는다.")).toBe(true);
    expect(isNearDuplicate("고객은 14일 안에 임금이 지급되어야 한다고 믿는다", "고객은 30일 안에 임금이 지급되어야 한다고 믿는다")).toBe(false);
  });
});

describe("collapseNearDuplicates", () => {
  it("keeps the first wording and merges the sources of the rest", () => {
    const out = collapseNearDuplicates([item("a", HAD, [chat("m1")]), item("b", HAS, [chat("m2"), doc("d1", 2)])]);
    expect(out).toHaveLength(1);
    expect(out[0].text).toBe(HAD);
    expect(out[0].sources.map((s) => s.messageId ?? s.documentId)).toEqual(["m1", "m2", "d1"]);
  });

  it("does not repeat a source both rows cite", () => {
    const out = collapseNearDuplicates([item("a", HAD, [chat("m1")]), item("b", HAS, [chat("m1")])]);
    expect(out[0].sources).toHaveLength(1);
  });

  it("does not change the input", () => {
    const first = item("a", HAD, [chat("m1")]);
    collapseNearDuplicates([first, item("b", HAS, [chat("m2")])]);
    expect(first.sources).toHaveLength(1);
  });

  it("applies the extra rule, so the same words on different dates stay separate", () => {
    const e = (id: string, date: string) => ({ ...item(id, "The client was paid late.", [chat(id)]), date, datePrecision: "DAY" as const });
    const out = withoutNearDuplicates({
      facts: [], goals: [], concerns: [], questionsForLawyer: [], deadlines: [],
      timeline: [e("a", "2026-01-01"), e("b", "2026-02-01"), e("c", "2026-01-01")],
    } as unknown as CaseIntake);
    expect(out.timeline.map((t) => t.id)).toEqual(["a", "b"]);
    expect(out.timeline[0].sources).toHaveLength(2);
  });
});

describe("one timeline event in different words (ilovelawyer-api#916)", () => {
  const e = (id: string, text: string, date: string | null, ...messages: string[]) =>
    ({ id, text, date, datePrecision: date ? "DAY" as const : "UNKNOWN" as const, sources: messages.map(chat) });

  it("folds rewordings from the same message on the same date, keeping the first wording", () => {
    const out = withoutNearDuplicates({
      facts: [], goals: [], concerns: [], questionsForLawyer: [], deadlines: [],
      timeline: [
        e("a", "The client received a text on the evening of the 20th telling them not to come in from next week.", null, "m1"),
        e("b", "The client received the text in the evening telling them not to come in from the following week.", null, "m1", "m2"),
        e("c", "The CEO told the client by text not to come in from next week.", null, "m2"),
        e("d", "The client joined the company.", "2023-06-01", "m3"),
        e("f", "The client signed an employment contract.", "2023-06-01", "m3"),
      ],
    } as unknown as CaseIntake);
    expect(out.timeline.map((t) => t.id)).toEqual(["a", "d", "f"]);
    expect(out.timeline[0].sources.map((s) => s.messageId)).toEqual(["m1", "m2"]);
  });

  it("needs the same date and a shared source when the words differ", () => {
    const joined = e("a", "The client joined the workplace.", "2023-06-01", "m1");
    expect(sameTimelineEvent(joined, e("b", "The client joined the design agency.", "2023-06-01", "m1"))).toBe(true);
    expect(sameTimelineEvent(joined, e("b", "The client joined the design agency.", "2023-06-02", "m1"))).toBe(false);
    expect(sameTimelineEvent(joined, e("b", "The client joined the design agency.", "2023-06-01", "m2"))).toBe(false);
  });

  it("matches an event told again in a later message only when the words mostly match", () => {
    const joined = e("a", "The client joined the design agency.", "2023-06-01", "m1");
    expect(sameTimelineEvent(joined, e("b", "The client joined on 1 June 2023.", "2023-06-01", "m3"))).toBe(true);
    expect(sameTimelineEvent(joined, e("b", "The client left the design agency.", "2023-06-01", "m3"))).toBe(false);
    const told = e("c", "The CEO told the client by text not to come in from next week.", null, "m1");
    expect(sameTimelineEvent(told, e("d", "The CEO told the client by text not to come in next week.", null, "m3"))).toBe(true);
    expect(sameTimelineEvent(told, e("d", "The client received a text in the evening.", null, "m3"))).toBe(false);
  });

  it("leaves Filipino particles out, so only the words that carry the event count", () => {
    const borrowed = e("a", "Nangutang ang kliyente sa barangay.", "2025-12-01", "m1");
    expect(sameTimelineEvent(borrowed, e("b", "Nangutang ang kliyente ng ₱20,000 noong 1 Disyembre 2025.", "2025-12-01", "m1"))).toBe(true);
    expect(sameTimelineEvent(borrowed, e("b", "Pumirma ang kliyente ng kasunduan.", "2025-12-01", "m1"))).toBe(false);
    expect(similarEventWording("Nagbayad ang kliyente sa barangay.", "Hindi nagbayad ang kliyente sa barangay.")).toBe(false);
  });

  it("compares Korean by syllable pairs and keeps a negation apart", () => {
    expect(similarEventWording("의뢰인은 디자인 회사에 입사했다.", "의뢰인은 2023년 6월 1일에 입사했다.")).toBe(true);
    expect(similarEventWording("의뢰인은 디자인 회사에 입사했다.", "의뢰인은 근로계약서에 서명했다.")).toBe(false);
    expect(similarEventWording("The client was paid for May.", "The client was not paid for May.")).toBe(false);
  });
});
