import { afterEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "@/lib/api/fetch";
import { createDocumentFolder, listDocumentFolders, moveDocuments, uploadDocument } from "../api";

vi.mock("@/lib/api/fetch", () => ({ apiFetch: vi.fn() }));
afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

describe("case document folders", () => {
  it("loads and creates folders belonging to the current case even when it has no files", async () => {
    await listDocumentFolders("current-case");
    expect(apiFetch).toHaveBeenCalledWith("/api/client/cases/current-case/documents/folders");
    await createDocumentFolder("current-case", "Bank evidence");
    expect(apiFetch).toHaveBeenLastCalledWith("/api/client/cases/current-case/documents/folders", {
      method: "POST",
      body: JSON.stringify({ name: "Bank evidence" }),
    });
  });
  it("clears the selected file’s folder using null", async () => {
    await moveDocuments("case", ["file"], null);
    expect(apiFetch).toHaveBeenCalledWith("/api/client/cases/case/documents/category", {
      method: "PATCH",
      body: JSON.stringify({ documentIds: ["file"], category: null }),
    });
  });
  it.each(["Bank evidence", undefined])(
    "registers the upload once in the chosen destination %s",
    async (category) => {
      const file = new File(["text"], "receipt.txt", { type: "text/plain" });
      vi.mocked(apiFetch).mockResolvedValueOnce({ uploadUrl: "/signed-upload", key: "file-key" });
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 200 })));
      await uploadDocument("case", file, undefined, category);
      expect(apiFetch).toHaveBeenLastCalledWith("/api/client/cases/case/documents", {
        method: "POST",
        body: JSON.stringify({
          key: "file-key",
          name: file.name,
          contentType: file.type,
          fileSize: file.size,
          category,
        }),
      });
      expect(apiFetch).toHaveBeenCalledTimes(2);
    },
  );
});
