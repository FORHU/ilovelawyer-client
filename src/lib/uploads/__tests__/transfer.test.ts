import { afterEach, describe, expect, it, vi } from "vitest";
import { putPartToS3 } from "@/lib/uploads/transfer";

// putPartToS3 against a fake XMLHttpRequest: a part that stored resolves (with its ETag, or null
// when the bucket's CORS config hides it), and only a part that didn't store rejects.

type Outcome = { status: number; etag?: string | null } | "network-error";

function fakeXhr(outcome: Outcome) {
  return class {
    status = 0;
    upload: { onprogress?: (e: { lengthComputable: boolean; loaded: number; total: number }) => void } = {};
    onload?: () => void;
    onerror?: () => void;
    onabort?: () => void;
    open() {}
    setRequestHeader() {}
    abort() { this.onabort?.(); }
    getResponseHeader(name: string) {
      return name === "ETag" && outcome !== "network-error" ? outcome.etag ?? null : null;
    }
    send() {
      queueMicrotask(() => {
        if (outcome === "network-error") return this.onerror?.();
        this.status = outcome.status;
        this.onload?.();
      });
    }
  };
}

const part = { size: 10 } as Blob;

afterEach(() => vi.unstubAllGlobals());

describe("putPartToS3", () => {
  it("resolves with the ETag when the bucket exposes it", async () => {
    vi.stubGlobal("XMLHttpRequest", fakeXhr({ status: 200, etag: '"abc"' }));
    await expect(putPartToS3("https://s3/part-1", part)).resolves.toBe('"abc"');
  });

  it.each([null, ""])("resolves with null, not an error, when a 2xx part's ETag reads as %j", async (etag) => {
    vi.stubGlobal("XMLHttpRequest", fakeXhr({ status: 200, etag }));
    const progress = vi.fn();
    await expect(putPartToS3("https://s3/part-1", part, progress)).resolves.toBeNull();
    expect(progress).toHaveBeenLastCalledWith(1);
  });

  it("rejects a non-2xx so the caller retries it", async () => {
    vi.stubGlobal("XMLHttpRequest", fakeXhr({ status: 503, etag: '"abc"' }));
    await expect(putPartToS3("https://s3/part-1", part)).rejects.toThrow("Upload to storage failed (503)");
  });

  it("rejects a network error so the caller retries it", async () => {
    vi.stubGlobal("XMLHttpRequest", fakeXhr("network-error"));
    await expect(putPartToS3("https://s3/part-1", part)).rejects.toThrow("Network error uploading to storage");
  });
});
