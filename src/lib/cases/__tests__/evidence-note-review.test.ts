import { afterEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "@/lib/api/fetch";
import type { CaseDocument } from "@/lib/types";
import { reviewNote, reviewOf } from "../evidence-note-review";

vi.mock("@/lib/api/fetch", () => ({ apiFetch: vi.fn() }));
afterEach(() => vi.clearAllMocks());
const original: CaseDocument = { id: "file-id", name: "Receipt.png", status: "READY", size: 100, uploadedAt: "2026-12-01", createdAt: "2026-12-01" };

describe("source-bound evidence note decisions", () => {
  it("treats a legacy AI note as an unconfirmed suggestion even if it contains a date", () => {
    const note = "Payment occurred on 3 March";
    expect(reviewOf({ ...original, note, noteBy: "AI" })).toMatchObject({ status: "SUGGESTED", suggestion: note, sourceDocumentId: original.id });
    expect(reviewOf({ ...original, note, noteBy: "CLIENT" }).status).toEqual("MANUAL");
    expect(reviewOf({ ...original, note: null, noteBy: "AI" }).status).toEqual("NONE");
  });
  it("retains an explicit decision even when legacy fields still have a different author", () => {
    const saved = { ...reviewOf(original), status: "MANUAL" as const, revision: 2, suggestion: "Earlier guess", suggestionDecision: "DECLINED" as const };
    expect(reviewOf({ ...original, noteBy: "CLIENT", note: "Disputed", noteReview: saved })).toBe(saved);
  });
  it("submits accept and decline against the exact source revision without sending note text or removing the file", async () => {
    for (const action of ["ACCEPT", "DECLINE"] as const) {
      await reviewNote("case", original.id, action, 7, "obsolete edit");
      expect(apiFetch).toHaveBeenLastCalledWith("/api/client/cases/case/documents/file-id/note-review", { method: "POST", body: JSON.stringify({ action, revision: 7 }) });
    }
  });
  it("sends the client’s text and known revision on a manual correction", async () => {
    await reviewNote("case", original.id, "MANUAL", 2, "Payment date is unknown");
    expect(apiFetch).toHaveBeenCalledWith("/api/client/cases/case/documents/file-id/note-review", { method: "POST", body: JSON.stringify({ action: "MANUAL", revision: 2, note: "Payment date is unknown" }) });
  });
});