import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "@/lib/api/fetch";
import type { CaseDocument, IntakeEvent } from "@/lib/types";
import { initialFields, intakeSuggestions, saveEvent, type SavedEvent } from "../timeline-events";

vi.mock("@/lib/api/fetch", () => ({ apiFetch: vi.fn() }));
const one: IntakeEvent = { id: "suggested-payment", text: "Payment", sources: [], date: "2025-05", datePrecision: "MONTH" };
const doc: CaseDocument = { id: "bank-record", name: "Bank.pdf", status: "READY", size: 1, createdAt: "2025-05-03", uploadedAt: "2025-06-03" };
const saved: SavedEvent = { ...initialFields(one), id: "stable-event", revision: 2, intakeItemId: one.id, origin: "INTAKE" };

beforeEach(() => vi.mocked(apiFetch).mockClear());
describe("case timeline", () => {
  it("adopts a suggestion once and leaves ambiguous regenerated rows visible", () => {
    const second = { ...one, id: "another", text: "Receipt arrived" };
    expect(intakeSuggestions([second, one], [saved])).toEqual([{ item: second, unique: true }]);
    expect(intakeSuggestions([one, { ...one }], [saved]).map(row => row.unique)).toEqual([false]);
    expect(intakeSuggestions([{ ...one, id: "new-id", text: "Refund requested" }], [saved])).toHaveLength(1);
  });
  describe("one event in several wordings (ilovelawyer-api#916)", () => {
    const said = (messageId: string) => ({ kind: "CLIENT" as const, messageId, documentId: null, documentName: null, page: null });
    const day = (id: string, text: string, ...messages: string[]): IntakeEvent =>
      ({ id, text, date: "2023-06-01", datePrecision: "DAY", sources: messages.map(said) });
    const joined = [
      day("j1", "The client joined the workplace.", "m1"),
      day("j2", "The client joined the design agency.", "m1", "m2"),
      day("j3", "The client joined on 1 June 2023.", "m1"),
      day("j4", "The client joined the employment on 1 June 2023.", "m3"),
    ];
    const contract = day("c1", "The client signed an employment contract.", "m1");
    const adoptedFrom = (item: IntakeEvent): SavedEvent => ({ ...initialFields(item), id: `saved-${item.id}`, revision: 1, intakeItemId: item.id, origin: "INTAKE" });

    it("shows the event once with the sources of every wording", () => {
      const rows = intakeSuggestions(joined.slice(0, 3), []);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ item: { id: "j1", text: "The client joined the workplace." }, unique: true });
      expect(rows[0].item.sources.map(s => s.messageId)).toEqual(["m1", "m2"]);
    });
    it("keeps a different event on the same day from the same message", () => {
      expect(intakeSuggestions([...joined.slice(0, 2), contract], []).map(row => row.item.id)).toEqual(["j1", "c1"]);
    });
    it("hides every wording once one of them is saved", () => {
      expect(intakeSuggestions([...joined.slice(0, 3), contract], [adoptedFrom(joined[1])]).map(row => row.item.id)).toEqual(["c1"]);
    });
    it("keeps hiding the saved event when a later read rewords it", () => {
      const reread = [day("j9", "The client started at the design agency and joined.", "m1"), contract];
      expect(intakeSuggestions(reread, [adoptedFrom(joined[0])]).map(row => row.item.id)).toEqual(["c1"]);
      expect(intakeSuggestions(reread, [{ ...adoptedFrom(joined[0]), origin: "CLIENT" }]).map(row => row.item.id)).toEqual(["j9", "c1"]);
    });
    it("treats a wording with no shared source as separate unless it is nearly the same words", () => {
      expect(intakeSuggestions([joined[0], joined[3]], []).map(row => row.item.id)).toEqual(["j1", "j4"]);
    });
  });
  it("retains unknown dates and deduplicates only confirmed document sources when adopting", () => {
    const source = { kind: "DOCUMENT" as const, documentId: doc.id, documentName: doc.name, page: 2, messageId: null };
    expect(initialFields({ ...one, date: "2025-05-01T00:00:00Z" }).date).toBe("2025-05");
    const event = { ...one, date: null, sources: [source, source, { ...source, documentId: "removed" }] };
    expect(initialFields(event, [doc])).toMatchObject({ date: null, datePrecision: "UNKNOWN", links: [{ kind: "DOCUMENT", itemId: doc.id }] });
  });
  it("reuses the create ID on retry and sends no derived identity fields when patching", async () => {
    const create = { id: "new", fields: initialFields(one), intakeItemId: one.id };
    await saveEvent("case", create, create.fields); await saveEvent("case", create, create.fields);
    const calls = vi.mocked(apiFetch).mock.calls;
    expect(calls[0]).toEqual(calls[1]);
    expect(JSON.parse(String(calls[0][1]?.body))).toMatchObject({ id: "new", intakeItemId: one.id });
    await saveEvent("case", { id: saved.id, fields: saved, revision: 0 }, saved);
    expect(calls[2][0]).toBe("/api/client/cases/case/timeline-events/stable-event");
    const body = JSON.parse(String(calls[2][1]?.body));
    expect(body.revision).toBe(0); expect(body).not.toHaveProperty("origin"); expect(body).not.toHaveProperty("id"); expect(body).not.toHaveProperty("intakeItemId");
  });
});
