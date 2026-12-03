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
    expect(intakeSuggestions([one, { ...one }], [saved]).map(row => row.unique)).toEqual([false, false]);
    expect(intakeSuggestions([{ ...one, id: "new-id" }], [saved])).toHaveLength(1);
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
