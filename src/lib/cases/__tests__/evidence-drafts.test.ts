import { afterEach, describe, expect, it, vi } from "vitest";
import { apiFetch, ApiError } from "@/lib/api/fetch";
import { acknowledgeDraft, confirmDraft, removeDraft, saveDraftNote, stageEmail, stageFile } from "../evidence-drafts";

vi.mock("@/lib/api/fetch", async (original) => ({ ...await original<typeof import("@/lib/api/fetch")>(), apiFetch: vi.fn() }));
const api = vi.mocked(apiFetch);
afterEach(() => { api.mockReset(); vi.unstubAllGlobals(); });

describe("evidence confirmation", () => {
  it("sends a timeline event only for a date the client reviewed", async () => {
    await confirmDraft("case", "a");
    expect(api.mock.lastCall?.[1]?.body).toBeUndefined();
    await confirmDraft("case", "b", { date: "2026-09-01", purpose: "Deposit paid" });
    expect(JSON.parse(String(api.mock.lastCall?.[1]?.body))).toEqual({ eventDate: "2026-09-01", eventPurpose: "Deposit paid" });
  });
  it("saves a pending note on its grant without confirming or creating a document", async () => {
    await saveDraftNote("case", "pending-item", "Payment confirmed");
    expect(api.mock.calls).toEqual([["/api/client/cases/case/evidence/drafts/pending-item/note", {
      method: "PATCH", body: JSON.stringify({ note: "Payment confirmed" }),
    }]]);
  });
  it("uploads bytes and records pending status, reserving the document association for Done", async () => {
    api.mockResolvedValueOnce({ id: "item", uploadUrl: "https://storage.invalid/upload" }).mockResolvedValueOnce({ id: "item" });
    const put = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", put);
    await stageFile("case", new File(["content"], "agreement.pdf", { type: "application/pdf" }), "suggestion-a");
    expect(api.mock.calls.map(call => call[0])).toEqual(["/api/client/cases/case/evidence/drafts", "/api/client/cases/case/evidence/drafts/item/uploaded"]);
    expect(JSON.parse(String(api.mock.calls[0][1]?.body))).toMatchObject({ suggestionId: "suggestion-a" });
    expect(put).toHaveBeenCalledTimes(1);
    await confirmDraft("case", "item");
    expect(api.mock.lastCall?.[0]).toBe("/api/client/cases/case/evidence/drafts/item/confirm");
  });

  it("reuses the grant without uploading bytes twice after a lost staging reply", async () => {
    api.mockResolvedValueOnce({ id: "original-grant", uploadUrl: "https://storage.invalid/upload" })
      .mockRejectedValueOnce(new Error("response lost")).mockResolvedValueOnce({ id: "original-grant" });
    const put = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", put);
    await expect(stageFile("case", new File(["receipt"], "receipt.pdf"))).rejects.toMatchObject({ draftId: "original-grant" });
    await expect(acknowledgeDraft("case", "original-grant")).resolves.toMatchObject({ id: "original-grant" });
    expect(put).toHaveBeenCalledTimes(1);
    expect(api.mock.calls.map(call => call[0])).toEqual(["/api/client/cases/case/evidence/drafts", ...Array(2).fill("/api/client/cases/case/evidence/drafts/original-grant/uploaded")]);
  });

  it("releases a definitively expired draft ID so the next retry can transfer the file again", async () => {
    const expired = new ApiError("Pending evidence not found", 404, "EVIDENCE_DRAFT_UNAVAILABLE");
    api.mockRejectedValueOnce(expired);
    await expect(acknowledgeDraft("case", "expired")).rejects.toBe(expired);
  });

  it("stages the selected email parts separately from removal of any one draft", async () => {
    const input = { messageId: "mail", includeEmail: false, attachmentPartIds: ["1", "3"], missingEvidenceId: "suggestion-b" };
    await stageEmail("case", input);
    await removeDraft("case", "item");
    expect(api.mock.calls[0]).toEqual(["/api/client/cases/case/evidence/drafts/gmail", { method: "POST", body: JSON.stringify(input) }]);
    expect(api.mock.calls[1]).toEqual(["/api/client/cases/case/evidence/drafts/item", { method: "DELETE" }]);
  });
});
