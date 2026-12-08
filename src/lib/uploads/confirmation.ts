import { create } from "zustand";
import { apiFetch, ApiError } from "@/lib/api/fetch";
import { useSession } from "@/lib/auth/session";
import { tr } from "@/lib/i18n/translate";
import type { CaseDocument } from "@/lib/types";
import { uploadId } from "./transfer";

export interface Confirmation {
  key: string;
  caseId: string;
  ownerId?: string;
  body: string;
  names: string[];
  state: "sending" | "unknown" | "retrying" | "review";
}

interface ConfirmItem {
  key: string;
  name: string;
  contentType: string;
  fileSize: number;
  folderId?: string;
  category?: string;
}

export const useConfirmations = create<{ entries: Confirmation[] }>(() => ({ entries: [] }));
const prefix = "ilovelawyer-upload-confirm:";

// Written before sending, so even a reload between the API commit and response can recover.
// Only the confirm payload lives in this tab. File bytes, tokens and signed URLs stay out.
function save(entry: Confirmation) {
  useConfirmations.setState(({ entries }) => ({ entries: [...entries.filter((e) => e.key !== entry.key), entry] }));
  try {
    sessionStorage.setItem(prefix + entry.key, JSON.stringify(entry));
  } catch {
    // Storage can be disabled or full. The panel can still retry in memory.
  }
}

export function dismissConfirmation(key: string) {
  useConfirmations.setState(({ entries }) => ({ entries: entries.filter((e) => e.key !== key) }));
  try {
    sessionStorage.removeItem(prefix + key);
  } catch { /* Storage unavailable. */ }
}

export function restoreConfirmations(ownerId: string) {
  try {
    for (const key of Object.keys(sessionStorage).filter((k) => k.startsWith(prefix))) {
      try {
        const entry: Confirmation = JSON.parse(sessionStorage.getItem(key)!);
        if (entry.ownerId !== ownerId || key !== prefix + entry.key || typeof entry.body !== "string" ||
          typeof entry.caseId !== "string" || !Array.isArray(entry.names) || !entry.names.every((name) => typeof name === "string")) continue;
        if (useConfirmations.getState().entries.some((e) => e.key === entry.key)) continue;
        save({ ...entry, state: entry.state === "review" ? "review" : "unknown" });
      } catch { /* Ignore an unreadable entry without losing the others. */ }
    }
  } catch { /* Storage unavailable. */ }
}

export function clearConfirmations() {
  useConfirmations.setState({ entries: [] });
  try {
    for (const key of Object.keys(sessionStorage).filter((k) => k.startsWith(prefix))) sessionStorage.removeItem(key);
  } catch { /* Storage unavailable. */ }
}

async function submit(entry: Confirmation): Promise<CaseDocument[] | undefined> {
  save(entry);
  try {
    const docs = await apiFetch<CaseDocument[]>(`/api/client/cases/${encodeURIComponent(entry.caseId)}/uploads/confirm`, {
      method: "POST",
      headers: { "Idempotency-Key": entry.key },
      body: entry.body,
    });
    if (!Array.isArray(docs) || docs.length !== entry.names.length || !docs.every((doc) => typeof doc?.id === "string")) {
      throw new Error("Incomplete upload confirmation");
    }
    dismissConfirmation(entry.key);
    return docs;
  } catch (err) {
    const rejected = err instanceof ApiError && err.status >= 400 && err.status < 500 &&
      ![408, 425, 429].includes(err.status);
    const conflict = err instanceof ApiError && err.code === "IDEMPOTENCY_CONFLICT";
    if (rejected && entry.state === "sending" && !conflict) {
      dismissConfirmation(entry.key);
      throw err;
    }
    // An older API can reject an already consumed grant on replay. That cannot establish
    // whether the original request committed. Never promote those files to a fresh upload.
    if (useConfirmations.getState().entries.some((e) => e.key === entry.key)) {
      save({ ...entry, state: rejected ? "review" : "unknown" });
    }
  }
}

export function confirmUploads(caseId: string, ownerId: string | undefined, items: ConfirmItem[]) {
  if (ownerId !== useSession.getState().user?.id) throw new Error(tr("The upload session has ended."));
  return submit({
    caseId, ownerId, key: uploadId(), body: JSON.stringify({ items }),
    names: items.map((item) => item.name), state: "sending",
  });
}

/** Only the original ordered body and key can be replayed, including after repeated failures. */
export async function retryConfirmation(key: string) {
  const entry = useConfirmations.getState().entries.find((e) => e.key === key);
  if (entry?.state !== "unknown" || entry.ownerId !== useSession.getState().user?.id) return;
  return submit({ ...entry, state: "retrying" });
}
