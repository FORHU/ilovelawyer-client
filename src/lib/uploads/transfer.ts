// Straight to S3 (not apiFetch: the API's bearer token never goes to a third-party URL). Ported from
// ilovelawyer-app's lib/cases/upload-batch.ts. XMLHttpRequest rather than fetch, since only it
// reports upload progress, which a large file needs to not look stuck.

import { msg } from "@/lib/i18n/msg";

/** Files per presign/confirm request (ilovelawyer-api DOCUMENT_UPLOAD_BATCH_MAX): only how a
 * selection is chunked, not a limit. */
export const UPLOAD_BATCH_SIZE = 50;
/** Files sent to S3 at once, inside the browser's ~6–10 connection pool. */
export const UPLOAD_CONCURRENCY = 6;

export function chunk<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size) as T[]);
  return out;
}

/** Like Promise.allSettled, but at most `concurrency` run at once. */
export async function mapPoolSettled<T, R>(items: readonly T[], concurrency: number, fn: (item: T, index: number) => Promise<R>): Promise<PromiseSettledResult<R>[]> {
  const results: PromiseSettledResult<R>[] = new Array(items.length);
  let next = 0;
  async function worker() {
    while (true) {
      const index = next++;
      if (index >= items.length) return;
      try {
        results[index] = { status: "fulfilled", value: await fn(items[index] as T, index) };
      } catch (reason) {
        results[index] = { status: "rejected", reason };
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(Math.max(concurrency, 1), items.length) }, () => worker()));
  return results;
}

/** One file to its presigned URL. `contentType` must be the one signed at presign. */
export function putFileToS3(url: string, file: Blob, contentType: string, onProgress?: (fraction: number) => void, signal?: AbortSignal): Promise<void> {
  return xhrPut(url, file, contentType, onProgress, signal).then(() => undefined);
}

/** The plain reason shown for a multipart file whose parts stored but which couldn't be completed:
 * the API refused it (409 MULTIPART_INCOMPLETE and the like) or it ran out of complete attempts. */
export const UPLOAD_NOT_FINISHED = msg("Upload couldn't be finished. Please try again or contact support.");

/**
 * One part of a multipart upload. Resolves with its ETag, or null when the part stored (2xx) but the
 * browser can't read the header, which happens when the bucket's CORS config doesn't expose ETag
 * (ilovelawyer-api#845). The caller then sends that part to complete without an etag and the API
 * fills it in from S3 ListParts; sending it again would only re-upload the bytes and get the same
 * unreadable header back. Rejects only when the PUT itself failed (a network error or a non-2xx),
 * which is worth retrying.
 */
export async function putPartToS3(url: string, part: Blob, onProgress?: (fraction: number) => void, signal?: AbortSignal): Promise<string | null> {
  return (await xhrPut(url, part, undefined, onProgress, signal)) || null;
}

function xhrPut(url: string, body: Blob, contentType: string | undefined, onProgress?: (fraction: number) => void, signal?: AbortSignal): Promise<string | null> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new Error("Upload cancelled"));
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    if (contentType) xhr.setRequestHeader("Content-Type", contentType);
    if (onProgress) {
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && e.total > 0) onProgress(e.loaded / e.total);
      };
    }
    const onAbort = () => xhr.abort();
    signal?.addEventListener("abort", onAbort, { once: true });
    const cleanup = () => signal?.removeEventListener("abort", onAbort);
    xhr.onload = () => {
      cleanup();
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(1);
        resolve(typeof xhr.getResponseHeader === "function" ? xhr.getResponseHeader("ETag") : null);
        return;
      }
      reject(new Error(`Upload to storage failed (${xhr.status})`));
    };
    xhr.onerror = () => {
      cleanup();
      reject(new Error("Network error uploading to storage"));
    };
    xhr.onabort = () => {
      cleanup();
      reject(new Error("Upload cancelled"));
    };
    xhr.send(body);
  });
}

/** Waits `ms` before another attempt; rejects at once when `signal` aborts. */
export function waitBeforeRetry(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new Error("Upload cancelled"));
    const onAbort = () => {
      clearTimeout(timer);
      reject(new Error("Upload cancelled"));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/** A browser-safe id: crypto.randomUUID needs HTTPS or localhost. */
export function uploadId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}`;
}
