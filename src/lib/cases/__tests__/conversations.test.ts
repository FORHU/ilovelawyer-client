import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "@/lib/api/fetch";
import { putDocumentBytes } from "../api";
import {
  conversationHref, fileTurn, getConversation, getIntakeMap, getIntakeSource, listConversations, openConversation,
  saveMessageDraft, sendTurn, uploadConversationFile, type Attachment,
} from "../conversations";

vi.mock("@/lib/api/fetch", () => ({ apiFetch: vi.fn() }));
vi.mock("../api", () => ({ contentTypeOf: (file: File) => file.type || "application/octet-stream", putDocumentBytes: vi.fn() }));
const request = vi.mocked(apiFetch);
const put = vi.mocked(putDocumentBytes);
beforeEach(() => vi.resetAllMocks());

describe("account conversations", () => {
  it("resumes the original account history even after some material is filed to a case", async () => {
    const summary = { id: "thread", caseId: null, title: "Question", updatedAt: "2026-12-15" };
    expect(conversationHref(summary)).toBe("/cases/new?conversation=thread");
    expect(conversationHref({ ...summary, caseId: "case" })).toBe("/cases/new?conversation=thread");
    await listConversations();
    await getConversation(summary.id);
    await openConversation("client-id", "case");
    expect(request.mock.calls).toEqual([
      ["/api/client/conversations"],
      ["/api/client/conversations/thread"],
      ["/api/client/conversations", { method: "POST", body: JSON.stringify({ id: "client-id", caseId: "case" }) }],
    ]);
  });

  it("keeps attach-only turns, filing decisions and editable drafts on their conversation", async () => {
    await sendTurn("thread", { id: "turn", documentIds: ["doc"] });
    await fileTurn("thread", { turnId: "turn", destination: "existing", caseId: "another-case" });
    await saveMessageDraft("thread", "assistant/message", "My revision");
    await getIntakeMap("case");
    expect(request.mock.calls).toEqual([
      ["/api/client/conversations/thread/turns", { method: "POST", body: JSON.stringify({ id: "turn", documentIds: ["doc"] }) }],
      ["/api/client/conversations/thread/filings", { method: "POST", body: JSON.stringify({ turnId: "turn", destination: "existing", caseId: "another-case" }) }],
      ["/api/client/conversations/thread/messages/assistant%2Fmessage/draft", { method: "PATCH", body: JSON.stringify({ draft: "My revision" }) }],
      ["/api/client/cases/case/intake-map"],
    ]);
  });

  it("requests only the open case's view when resuming, sending, filing, editing or opening its source", async () => {
    const view = "case/one";
    await getConversation("thread", view);
    await sendTurn("thread", { id: "turn", text: "What dates should I include?" }, view);
    await fileTurn("thread", { turnId: "turn", destination: "existing", caseId: "other" }, view);
    await saveMessageDraft("thread", "message", "My wording", view);
    await getIntakeSource(view, "old/message");
    expect(request.mock.calls.map(([url]) => url)).toEqual([
      "/api/client/conversations/thread?viewCaseId=case%2Fone",
      "/api/client/conversations/thread/turns?viewCaseId=case%2Fone",
      "/api/client/conversations/thread/filings?viewCaseId=case%2Fone",
      "/api/client/conversations/thread/messages/message/draft?viewCaseId=case%2Fone",
      "/api/client/cases/case%2Fone/intake-sources/old%2Fmessage",
    ]);
  });

  it("reuses uploaded bytes after a confirmation failure and reuses confirmed IDs on turn retry", async () => {
    const doc = { id: "doc", name: "letter.pdf", ragStatus: "PENDING" };
    const attachment: Attachment = { file: new File(["sample"], "letter.pdf", { type: "application/pdf" }) };
    request.mockResolvedValueOnce({ key: "staged/key", uploadUrl: "signed" }).mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(doc);
    const assertOwner = vi.fn();
    await expect(uploadConversationFile("thread", attachment, assertOwner)).rejects.toThrow("offline");
    await expect(uploadConversationFile("thread", attachment, assertOwner)).resolves.toEqual(doc);
    await expect(uploadConversationFile("thread", attachment, assertOwner)).resolves.toEqual(doc);
    expect(put).toHaveBeenCalledExactlyOnceWith("signed", attachment.file, "application/pdf");
    expect(request.mock.calls[0]).toEqual(["/api/client/conversations/thread/uploads/presign", {
      method: "POST", body: JSON.stringify({ filename: "letter.pdf", contentType: "application/pdf", fileSize: 6 }),
    }]);
    expect(request.mock.calls[1]).toEqual(["/api/client/conversations/thread/uploads/confirm", {
      method: "POST", body: JSON.stringify({ key: "staged/key", name: "letter.pdf", contentType: "application/pdf", fileSize: 6 }),
    }]);
    expect(request.mock.calls[2]).toEqual(request.mock.calls[1]);
    expect(request).toHaveBeenCalledTimes(3);
  });

  it("checks the account again before transferring a selected file", async () => {
    request.mockResolvedValueOnce({ key: "owned-key", uploadUrl: "signed" });
    const assertOwner = vi.fn().mockReturnValueOnce(undefined).mockImplementation(() => { throw new Error("signed out"); });
    await expect(uploadConversationFile("old-session", { file: new File(["private"], "brief.txt") }, assertOwner)).rejects.toThrow("signed out");
    expect(put).not.toHaveBeenCalled();
    expect(request).toHaveBeenCalledTimes(1);
  });
});
