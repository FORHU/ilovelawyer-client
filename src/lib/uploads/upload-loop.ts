import { ApiError, apiFetch } from "@/lib/api/fetch";
import { contentTypeOf } from "@/lib/cases/api";
import type { CaseDocument } from "@/lib/types";
import { chunk, mapPoolSettled, putFileToS3, putPartToS3, uploadId, UPLOAD_BATCH_SIZE, UPLOAD_CONCURRENCY, UPLOAD_NOT_FINISHED, waitBeforeRetry } from "./transfer";
import { tr } from "@/lib/i18n/translate";
import { useUploadsStore } from "./uploads-store";
import { useSession } from "@/lib/auth/session";
import { confirmUploads } from "./confirmation";

/** Where one file goes: its folder, and a category that stops AI categorization (a folder upload's
 * top-level folder name). */
export interface UploadPlacement {
  folderId?: string | null;
  category?: string;
}

export interface UploadHooks {
  signal?: AbortSignal;
  onFileProgress?: (file: File, fraction: number) => void;
  onFileSettled?: (file: File, status: "done" | "failed" | "cancelled", error?: string) => void;
  onConfirmationPending?: (file: File) => void;
}

export interface UploadResult {
  added: CaseDocument[];
  failed: { file: File; name: string; reason: string }[];
  /** Already sent to storage. Their original confirm requests remain in the upload panel. */
  awaitingConfirmation?: File[];
}

type Presigned =
  | { key: string; uploadUrl: string }
  | { key: string; multipart: { uploadId: string; partSize: number; parts: { partNumber: number; url: string }[] } };

const PART_CONCURRENCY = 3;
const PART_ATTEMPTS = 3;

const base = (caseId: string) => `/api/client/cases/${encodeURIComponent(caseId)}/uploads`;

type SentPart = { partNumber: number; etag?: string };

async function send(caseId: string, item: Presigned, file: File, contentType: string, onProgress?: (f: number) => void, signal?: AbortSignal) {
  if ("uploadUrl" in item) return putFileToS3(item.uploadUrl, file, contentType, onProgress, signal);
  const { uploadId: id, partSize, parts } = item.multipart;
  const sent = new Array<number>(parts.length).fill(0);
  const report = () => onProgress?.(sent.reduce((a, b) => a + b, 0) / Math.max(file.size, 1));
  const settled = await mapPoolSettled(parts, PART_CONCURRENCY, async (part, i): Promise<SentPart> => {
    const blob = file.slice(i * partSize, Math.min(file.size, (i + 1) * partSize));
    let lastError: unknown;
    for (let attempt = 0; attempt < PART_ATTEMPTS && !signal?.aborted; attempt += 1) {
      let etag: string | null;
      try {
        etag = await putPartToS3(part.url, blob, (fraction) => {
          sent[i] = fraction * blob.size;
          report();
        }, signal);
      } catch (err) {
        // A network error or a non-2xx: the part didn't store, so send it again.
        lastError = err;
        sent[i] = 0;
        continue;
      }
      // Stored. Without a readable ETag it's still never sent again: the API completes it from
      // S3 ListParts (ilovelawyer-api#845).
      return etag ? { partNumber: part.partNumber, etag } : { partNumber: part.partNumber };
    }
    throw lastError ?? new Error("Upload cancelled");
  });
  const failedPart = settled.find((r) => r.status === "rejected");
  if (failedPart) throw (failedPart as PromiseRejectedResult).reason;
  const sentParts = settled.map((r) => (r as PromiseFulfilledResult<SentPart>).value);
  const completion = JSON.stringify({ key: item.key, uploadId: id, parts: sentParts });
  for (let attempt = 1; ; attempt += 1) {
    try {
      await apiFetch(`${base(caseId)}/multipart/complete`, { method: "POST", body: completion, signal });
      return;
    } catch (err) {
      // Cancelled, or the session ended (a failed token refresh, whatever its status): the error
      // already says so, and another try can't succeed.
      if (signal?.aborted || !useSession.getState().user) throw err;
      // A transient failure (503 MULTIPART_RETRYABLE, a gateway error, or no response): the API
      // keeps the upload open, so complete it again on the same grant. No part is sent again and
      // nothing is released in between; complete is safe to replay (ilovelawyer-api#845).
      if (retryableCompletion(err) && attempt < COMPLETE_ATTEMPTS) {
        await waitBeforeRetry(completeRetryDelay(err, attempt), signal);
        continue;
      }
      console.error("Completing a multipart upload failed", { key: item.key, uploadId: id, attempts: attempt, missingEtags: sentParts.some((p) => !p.etag), err });
      throw completionFailure(err);
    }
  }
}

/** Tries of multipart/complete per file, waiting 1 s, 2 s, then 4 s between them. */
const COMPLETE_ATTEMPTS = 4;
const COMPLETE_RETRY_BASE_MS = 1000;
/** The longest a Retry-After from the API is honored. */
const COMPLETE_RETRY_MAX_MS = 8000;

function retryableCompletion(err: unknown): boolean {
  return err instanceof ApiError && (err.status === 0 || err.status === 502 || err.status === 503 || err.status === 504);
}

function completeRetryDelay(err: unknown, attempt: number): number {
  const retryAfter = err instanceof ApiError ? err.retryAfterSeconds : undefined;
  const ms = retryAfter !== undefined ? retryAfter * 1000 : COMPLETE_RETRY_BASE_MS * 2 ** (attempt - 1);
  return Math.min(ms, COMPLETE_RETRY_MAX_MS);
}

/** What a file that couldn't be completed fails with, the same as ilovelawyer-app's: the plain copy
 * for a refusal (409 MULTIPART_INCOMPLETE and the like) or a server that stayed unavailable. A
 * sign-in or permission error (401, 403) and no connection keep their own message, which says
 * what to do. */
function completionFailure(err: unknown): unknown {
  if (!(err instanceof ApiError) || err.status === 0 || err.status === 401 || err.status === 403) return err;
  return new Error(tr(UPLOAD_NOT_FINISHED), { cause: err });
}

/** Closes the grants of files that won't be confirmed and drops their parts. Best-effort. */
async function release(caseId: string, items: Presigned[], ownerId: string | undefined) {
  if (!items.length || useSession.getState().user?.id !== ownerId) return;
  await apiFetch(`${base(caseId)}/cancel`, {
    method: "POST",
    body: JSON.stringify({ items: items.map((i) => ({ key: i.key, ...("multipart" in i ? { uploadId: i.multipart.uploadId } : {}) })) }),
  }).catch(() => undefined);
}

/**
 * The client app's upload loop, the same as the lawyer app's (client upload parity, phase 3):
 * presign and confirm 50 files a request through /api/client/cases/:caseId/uploads, several files
 * to S3 at once, files over 100 MB in parts (a part that failed to store is retried), no size
 * limit. One failure doesn't stop the rest; `signal` stops it all and releases what wasn't confirmed.
 */
export async function uploadFilesInChunks({
  caseId,
  files,
  perFile,
  signal,
  onFileProgress,
  onFileSettled,
  onConfirmationPending,
}: { caseId: string; files: File[]; perFile?: (file: File) => UploadPlacement } & UploadHooks): Promise<UploadResult> {
  const ownerId = useSession.getState().user?.id;
  const added: CaseDocument[] = [];
  const failed: UploadResult["failed"] = [];
  const awaitingConfirmation: File[] = [];
  const fail = (file: File, reason: string) => {
    const cancelled = !!signal?.aborted;
    failed.push({ file, name: file.name, reason: cancelled ? "Cancelled" : reason });
    onFileSettled?.(file, cancelled ? "cancelled" : "failed", cancelled ? undefined : reason);
  };

  for (const group of chunk(files, UPLOAD_BATCH_SIZE)) {
    if (signal?.aborted) {
      group.forEach((file) => fail(file, "Cancelled"));
      continue;
    }
    const types = group.map(contentTypeOf);
    const placements = group.map((file) => perFile?.(file) ?? {});
    let items: Presigned[];
    try {
      const res = await apiFetch<{ items: Presigned[] }>(`${base(caseId)}/presign`, {
        method: "POST",
        body: JSON.stringify({
          files: group.map((file, i) => ({
            filename: file.name,
            contentType: types[i],
            fileSize: file.size,
            ...(placements[i]!.folderId ? { folderId: placements[i]!.folderId } : {}),
          })),
        }),
      });
      items = res.items;
      if (!items || items.length !== group.length) throw new Error("Presign batch size mismatch");
    } catch (err) {
      group.forEach((file) => fail(file, err instanceof Error ? err.message : "Upload failed"));
      continue;
    }

    const settled = await mapPoolSettled(group, UPLOAD_CONCURRENCY, async (file, i) => {
      await send(caseId, items[i]!, file, types[i]!, onFileProgress && ((fraction) => onFileProgress(file, fraction)), signal);
      return { file, item: items[i]!, contentType: types[i]!, placement: placements[i]! };
    });

    const unconfirmed: Presigned[] = [];
    const sentOk = settled.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
    settled.forEach((r, i) => {
      if (r.status === "rejected") {
        unconfirmed.push(items[i]!);
        fail(group[i]!, r.reason instanceof Error ? r.reason.message : String(r.reason));
      }
    });

    if (sentOk.length && signal?.aborted) {
      sentOk.forEach(({ file, item }) => {
        unconfirmed.push(item);
        fail(file, "Cancelled");
      });
    } else if (sentOk.length) {
      let docs: CaseDocument[] | undefined;
      try {
        docs = await confirmUploads(caseId, ownerId, sentOk.map(({ file, item, contentType, placement }) => ({
          key: item.key, name: file.name, contentType, fileSize: file.size,
          ...(placement.folderId ? { folderId: placement.folderId } : {}),
          ...(placement.category ? { category: placement.category } : {}),
        })));
      } catch (err) {
        sentOk.forEach(({ file, item }) => {
          unconfirmed.push(item);
          fail(file, err instanceof Error ? err.message : "Upload failed");
        });
        await release(caseId, unconfirmed, ownerId);
        continue;
      }
      if (docs) {
        added.push(...docs);
        sentOk.forEach(({ file }) => onFileSettled?.(file, "done"));
      } else {
        for (const { file } of sentOk) {
          awaitingConfirmation.push(file);
          onConfirmationPending?.(file);
        }
      }
    }
    await release(caseId, unconfirmed, ownerId);
  }
  return { added, failed, awaitingConfirmation };
}

/** Runs an upload with a row in the upload panel: progress, Cancel, and Retry for failed files. */
export async function runTrackedUpload({
  label,
  isFolder = false,
  files,
  run,
}: {
  label: string;
  isFolder?: boolean;
  files: File[];
  run: (files: File[], hooks: UploadHooks) => Promise<UploadResult>;
}): Promise<UploadResult> {
  const id = uploadId();
  const controller = new AbortController();
  useUploadsStore.getState().start({ id, label, isFolder, files, cancel: () => controller.abort() });
  let result: UploadResult = { added: [], failed: [] };
  try {
    result = await run(files, {
      signal: controller.signal,
      onFileProgress: (file, fraction) => useUploadsStore.getState().progress(id, file, fraction),
      onFileSettled: (file, status, error) => useUploadsStore.getState().settle(id, file, status, error),
      onConfirmationPending: (file) => useUploadsStore.getState().awaitConfirmation(id, file),
    });
    return result;
  } finally {
    const retryFiles = controller.signal.aborted ? [] : result.failed.map(({ file }) => file);
    useUploadsStore.getState().finish(id, retryFiles.length ? () => void runTrackedUpload({ label, isFolder, files: retryFiles, run }) : undefined);
  }
}
