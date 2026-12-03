import { afterEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "@/lib/api/fetch";
import { confirmDraft, removeDraft, stageEmail, stageFile } from "../evidence-drafts";

vi.mock("@/lib/api/fetch", () => ({ apiFetch: vi.fn() }));
const api = vi.mocked(apiFetch);
afterEach(() => { api.mockReset(); vi.unstubAllGlobals(); });

describe("evidence confirmation", () => {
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

  it("stages the selected email parts separately from removal of any one draft", async () => {
    const input = { messageId: "mail", includeEmail: false, attachmentPartIds: ["1", "3"], missingEvidenceId: "suggestion-b" };
    await stageEmail("case", input);
    await removeDraft("case", "item");
    expect(api.mock.calls[0]).toEqual(["/api/client/cases/case/evidence/drafts/gmail", { method: "POST", body: JSON.stringify(input) }]);
    expect(api.mock.calls[1]).toEqual(["/api/client/cases/case/evidence/drafts/item", { method: "DELETE" }]);
  });
});
