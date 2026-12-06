import { beforeEach, expect, it, vi } from "vitest";
import { useSession } from "@/lib/auth/session";
import { retryStoryUpload, startStoryUploads, storyUploadsFor } from "../story-uploads";
import { acknowledgeDraft, confirmDraft, DraftAcknowledgementError, stageFile } from "../evidence-drafts";

vi.mock("../evidence-drafts", async (load) => ({
  ...(await load<typeof import("../evidence-drafts")>()),
  acknowledgeDraft: vi.fn(), confirmDraft: vi.fn(), stageFile: vi.fn(),
}));
const file = new File(["fictional"], "proof.txt");
const saved = vi.fn();
const owner = { id: "client", email: "client@example.test", name: null, username: "client", role: "USER" as const };
const draft = { id: "grant", name: file.name, source: "FILE" as const, suggestionId: null };
const transfers = () => storyUploadsFor(owner.id, "new-case");
beforeEach(() => {
  vi.resetAllMocks();
  useSession.getState().clear();
  useSession.getState().setSession(owner, "test");
});

it("stages a story attachment once and releases its bytes without adding it to the case", async () => {
  vi.mocked(stageFile).mockResolvedValue(draft);
  startStoryUploads(owner.id, "new-case", [file], saved);
  startStoryUploads(owner.id, "new-case", [file], saved);
  await vi.waitFor(() => expect(saved).toHaveBeenCalledOnce());
  expect(stageFile).toHaveBeenCalledExactlyOnceWith("new-case", file);
  expect(confirmDraft).not.toHaveBeenCalled();
  expect(transfers()[0]).toMatchObject({ status: "ready", file: undefined });
});

it("acknowledges already uploaded bytes on retry", async () => {
  vi.mocked(stageFile).mockRejectedValueOnce(new DraftAcknowledgementError("grant", new Error("Disconnected")));
  vi.mocked(acknowledgeDraft).mockResolvedValue(draft);
  startStoryUploads(owner.id, "new-case", [file], saved);
  await vi.waitFor(() => expect(transfers()[0]?.status).toBe("failed"));
  retryStoryUpload("new-case", transfers()[0], saved);
  await vi.waitFor(() => expect(saved).toHaveBeenCalledOnce());
  expect(acknowledgeDraft).toHaveBeenCalledExactlyOnceWith("new-case", "grant");
  expect(stageFile).toHaveBeenCalledTimes(1);
});

it("clears original references and never confirms after sign-out", async () => {
  let finish!: (value: typeof draft) => void;
  vi.mocked(stageFile).mockReturnValue(new Promise(resolve => { finish = resolve; }));
  startStoryUploads(owner.id, "new-case", [file], saved);
  useSession.getState().clear();
  useSession.getState().setSession({ ...owner, id: "other" }, "test");
  finish(draft);
  await Promise.resolve();
  expect(confirmDraft).not.toHaveBeenCalled();
  expect(transfers()).toEqual([]);
});