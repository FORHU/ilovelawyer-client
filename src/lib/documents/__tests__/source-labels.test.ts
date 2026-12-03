import { describe, expect, it } from "vitest";
import { translate, type T } from "@/lib/i18n/translate";
import type { CaseDocument, IntakeSource } from "@/lib/types";
import { sourceLabels } from "../source-labels";

const en: T = (key, vars) => translate("en", key, vars);
const day = "2026-12-01T06:00:00Z";
const bank: CaseDocument = { id: "evidence-a", name: "IMG_1042.png", status: "READY", note: "March rent", noteBy: "CLIENT", size: 3502, uploadedAt: day, createdAt: day };
const chat: CaseDocument = { ...bank, id: "evidence-b", note: "Landlord acknowledged payment" };
const source = (doc: CaseDocument): IntakeSource => ({ kind: "DOCUMENT", documentName: doc.name, documentId: doc.id, page: null, messageId: null });
const labelsFor = (docs: CaseDocument[]) => sourceLabels(en, docs.map(source), new Map(docs.map(doc => [doc.id, doc])));

describe("sourceLabels", () => {
  it("uses the two notes to distinguish the same filename and page, regardless of order", () => {
    const labels = labelsFor([bank, chat]);
    expect(labels[0]).toContain("March rent");
    expect(labels[1]).toContain("Landlord acknowledged payment");
    expect(labelsFor([chat, bank])).toEqual([...labels].reverse());
  });

  it("keeps an unreviewed date out of original-file labels", () => {
    const [draft, confirmed] = labelsFor([{ ...bank, noteBy: "AI", note: "Paid on March 2" }, chat]);
    expect(draft).not.toContain("March 2");
    expect(draft).toContain("Uploaded");
    expect(confirmed).toContain("Landlord acknowledged payment");
  });
  it("preserves the existing citation labels outside the review pilot", () => {
    const docs: CaseDocument[] = [{ ...bank, noteBy: "AI", note: "Suggested wording" }, chat];
    expect(sourceLabels(en, docs.map(source), new Map(docs.map(d => [d.id, d])), false)[0]).toContain("Suggested wording");
  });
  it("uses file metadata and distinguishable stable identifiers when neither version has notes", () => {
    const labels = labelsFor([{ ...bank, note: null }, { ...chat, note: null }]);
    expect(labels[0]).toContain("Uploaded");
    expect(labels[0]).toContain("evidence-a");
    expect(labels[1]).toContain("evidence-b");
  });

  it("keeps the normal label for a single original and repeated citations of the same record", () => {
    expect(labelsFor([bank, bank])).toEqual(["From IMG_1042.png", "From IMG_1042.png"]);
  });
});
