import { create } from "zustand";
import { useSession } from "@/lib/auth/session";
import { acknowledgeDraft, confirmDraft, DraftAcknowledgementError, stageFile } from "./evidence-drafts";
import { ApiError } from "@/lib/api/fetch";

interface Transfer {
  name: string;
  file?: File;
  status: "saving" | "failed" | "saved";
  draftId?: string;
  staged?: boolean;
}
const empty: Transfer[] = [];
const store = create<Record<string, Transfer[]>>(() => ({}));
const key = (owner: string, caseId: string) => JSON.stringify([owner, caseId]);
useSession.subscribe((now, before) => {
  if (now.user?.id !== before.user?.id) store.setState({}, true);
});

export function storyUploadsFor(owner: string, caseId: string) { return store.getState()[key(owner, caseId)] ?? empty; }

export function useStoryUploads(caseId: string) {
  const owner = useSession(s => s.user?.id ?? "");
  return store(s => s[key(owner, caseId)] ?? empty);
}

async function save(owner: string, caseId: string, item: Transfer, saved: () => void) {
  const id = key(owner, caseId);
  const current = () => useSession.getState().user?.id === owner && storyUploadsFor(owner, caseId).includes(item);
  const update = (status: Transfer["status"]) => {
    item.status = status;
    store.setState(s => ({ [id]: [...s[id]] }));
  };
  if (!current() || !item.file) return;
  update("saving");
  try {
    if (!item.staged) {
      const draft = item.draftId ? await acknowledgeDraft(caseId, item.draftId) : await stageFile(caseId, item.file);
      item.draftId = draft.id;
      item.staged = true;
    }
    if (!current()) return;
    await confirmDraft(caseId, item.draftId!);
  } catch (err) {
    if (!current()) return;
    if (err instanceof DraftAcknowledgementError) item.draftId = err.draftId;
    if (err instanceof ApiError && err.code === "EVIDENCE_DRAFT_UNAVAILABLE") {
      item.draftId = undefined;
      item.staged = false;
    }
    update("failed");
    return;
  }
  if (current()) {
    item.file = undefined;
    update("saved");
    saved();
  }
}

export function startStoryUploads(owner: string, caseId: string, files: File[], saved: () => void) {
  const id = key(owner, caseId);
  if (!files.length || useSession.getState().user?.id !== owner || store.getState()[id]) return;
  const items: Transfer[] = files.map(file => ({ name: file.name, file, status: "saving" }));
  store.setState({ [id]: items });
  for (const item of items) void save(owner, caseId, item, saved);
}

export function retryStoryUpload(caseId: string, item: Transfer, saved: () => void) {
  const owner = useSession.getState().user?.id;
  if (owner && item.status === "failed") void save(owner, caseId, item, saved);
}
