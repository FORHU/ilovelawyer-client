import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";

// The client upload loop (uploadFilesInChunks), the upload panel's tracking around it, and
// uploadAll's folder trees, with the API and S3 replaced by fakes.

const apiFetch = vi.fn();
const putFileToS3 = vi.fn();
const putPartToS3 = vi.fn();
const retryDelays: number[] = [];

vi.mock("@/lib/api/fetch", async (original) => ({
  ...await original<typeof import("@/lib/api/fetch")>(),
  apiFetch: (...args: unknown[]) => apiFetch(...args),
}));
vi.mock("@/lib/uploads/transfer", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/uploads/transfer")>();
  return {
    ...actual,
    putFileToS3: (...args: unknown[]) => putFileToS3(...args),
    putPartToS3: (...args: unknown[]) => putPartToS3(...args),
    waitBeforeRetry: async (ms: number) => { retryDelays.push(ms); },
  };
});

import { runTrackedUpload, uploadFilesInChunks, type UploadHooks, type UploadResult } from "@/lib/uploads/upload-loop";
import { batchTotals, useUploadsStore } from "@/lib/uploads/uploads-store";
import { collectFromFileList } from "@/lib/uploads/collect-entries";
import { uploadAll } from "@/lib/cases/queries";
import { DocumentUploadSelection } from "@/lib/documents/upload-selection";
import { clearConfirmations, restoreConfirmations, retryConfirmation, useConfirmations } from "@/lib/uploads/confirmation";
import { ApiError } from "@/lib/api/fetch";
import { useSession } from "@/lib/auth/session";

const MB = 1024 * 1024;

function sizedFile(name: string, size: number): File {
  const file = new File(["x"], name);
  Object.defineProperty(file, "size", { value: size });
  Object.defineProperty(file, "slice", { value: (start: number, end: number) => ({ size: end - start }) });
  return file;
}

function pickedFile(path: string): File {
  const file = new File(["x"], path.split("/").pop()!);
  Object.defineProperty(file, "webkitRelativePath", { value: path });
  return file;
}

function body(call: unknown[]) {
  return JSON.parse((call[1] as { body: string }).body);
}

const call = (suffix: string) => apiFetch.mock.calls.find(([url]) => (url as string).endsWith(suffix));

beforeEach(() => {
  clearConfirmations();
  apiFetch.mockReset();
  putFileToS3.mockReset().mockResolvedValue(undefined);
  putPartToS3.mockReset();
  retryDelays.length = 0;
  useUploadsStore.setState({ batches: [] });
});

describe("confirm recovery in the upload panel", () => {
  const upload = (files: File[]) => runTrackedUpload({
    files, label: "Synthetic files",
    run: (batch, hooks) => uploadFilesInChunks({ caseId: "case-1", files: batch, ...hooks }),
  });

  it("replays the committed batch after a lost response and reload, retrying just a failed PUT separately", async () => {
    const storage = {
      setItem(key: string, value: string) { Object.assign(this, { [key]: value }); },
      getItem(key: string) { return (this as Record<string, unknown>)[key]; },
      removeItem(key: string) { Reflect.deleteProperty(this, key); },
    };
    vi.stubGlobal("sessionStorage", storage);
    onTestFinished(() => { clearConfirmations(); useSession.getState().clear(); vi.unstubAllGlobals(); });
    useSession.setState({ user: { id: "owner", role: "USER", username: "fixture", email: "fixture@example.invalid", name: "Fixture" } });
    const documents = new Map<string, { id: string }[]>();
    const presigned: string[][] = [];
    const confirmations: { body: string; headers: Record<string, string> }[] = [];
    let dropResponse = true;
    apiFetch.mockImplementation(async (url: string, options) => {
      const data = JSON.parse(options.body);
      if (url.endsWith("/presign")) {
        const names = data.files.map((f: { filename: string }) => f.filename);
        presigned.push(names);
        return { items: names.map((name: string) => ({ key: `grant-${presigned.length}-${name}`, uploadUrl: name })) };
      }
      if (url.endsWith("/confirm")) {
        confirmations.push(options);
        const key = options.headers["Idempotency-Key"];
        expect(key).toBeTruthy();
        if (!documents.has(key)) documents.set(key, data.items.map((i: { key: string }) => ({ id: i.key })));
        if (dropResponse) { dropResponse = false; throw new ApiError("Response lost", 0); }
        return documents.get(key);
      }
    });
    putFileToS3.mockImplementation(async (url) => {
      if (url === "retry.pdf" && presigned.length === 1) throw new Error("PUT failed");
    });
    const files = ["b.pdf", "retry.pdf", "a.pdf"].map((name) => new File(["fixture"], name));
    const result = await upload(files);
    expect(result.failed.map((f) => f.name)).toEqual(["retry.pdf"]);
    expect(result.awaitingConfirmation?.map((f) => f.name)).toEqual(["b.pdf", "a.pdf"]);
    expect(body(call("/cancel")!).items).toEqual([{ key: "grant-1-retry.pdf" }]);
    const [batch] = useUploadsStore.getState().batches;
    batch!.retry!();
    await vi.waitFor(() => expect(confirmations).toHaveLength(2));
    expect(presigned).toEqual([["b.pdf", "retry.pdf", "a.pdf"], ["retry.pdf"]]);

    useConfirmations.setState({ entries: [] }); // This tab reloaded after the server committed.
    restoreConfirmations("other-account");
    expect(useConfirmations.getState().entries).toEqual([]);
    restoreConfirmations("owner");
    const [entry] = useConfirmations.getState().entries;
    expect(entry).toMatchObject({ names: ["b.pdf", "a.pdf"], state: "unknown" });
    const [replayed, concurrent] = await Promise.all([retryConfirmation(entry!.key), retryConfirmation(entry!.key)]);
    expect(replayed).toEqual([{ id: "grant-1-b.pdf" }, { id: "grant-1-a.pdf" }]);
    expect(concurrent).toBeUndefined();
    expect(confirmations).toHaveLength(3);
    expect(confirmations[2]).toEqual(confirmations[0]);
    expect(confirmations[1]!.headers).not.toEqual(confirmations[0]!.headers);
    expect([...documents.values()].flat()).toHaveLength(3);
    expect(presigned).toHaveLength(2);
    expect(putFileToS3).toHaveBeenCalledTimes(4);
    expect(useConfirmations.getState().entries).toEqual([]);
    restoreConfirmations("owner");
    expect(useConfirmations.getState().entries).toEqual([]);
  });

  it("keeps a legacy consumed-grant rejection out of the fresh upload queue", async () => {
    apiFetch.mockResolvedValueOnce({ items: [{ key: "grant", uploadUrl: "storage" }] })
      .mockRejectedValueOnce(new ApiError("Gateway timed out", 504))
      .mockRejectedValueOnce(new ApiError("Already confirmed", 400));
    await upload([new File(["x"], "x.txt")]);
    const [entry] = useConfirmations.getState().entries;
    await retryConfirmation(entry!.key);
    expect(useConfirmations.getState().entries[0]?.state).toBe("review");
    await retryConfirmation(entry!.key);
    expect(apiFetch).toHaveBeenCalledTimes(3);
    expect(call("/cancel")).toBeUndefined();
    expect(useUploadsStore.getState().batches).toEqual([]);
  });

  it("releases a rejected first confirmation and allows a normal file retry", async () => {
    apiFetch.mockResolvedValueOnce({ items: [{ key: "grant", uploadUrl: "storage" }] })
      .mockRejectedValueOnce(new ApiError("File type rejected", 422)).mockResolvedValueOnce({});
    const result = await upload([new File(["x"], "x.txt")]);
    expect(result.failed[0]?.reason).toBe("File type rejected");
    expect(body(call("/cancel")!).items).toEqual([{ key: "grant" }]);
    expect(useConfirmations.getState().entries).toEqual([]);
    expect(useUploadsStore.getState().batches[0]?.retry).toBeTypeOf("function");
  });

  it("keeps the same intent after another ambiguous reply and stops on an explicit key conflict", async () => {
    apiFetch.mockResolvedValueOnce({ items: [{ key: "grant", uploadUrl: "storage" }] })
      .mockResolvedValueOnce(undefined) // An incomplete success response can also follow a commit.
      .mockRejectedValueOnce(new ApiError("No response", 0))
      .mockRejectedValueOnce(new ApiError("Different contents", 409, "IDEMPOTENCY_CONFLICT"));
    await upload([new File(["x"], "x.txt")]);
    const [entry] = useConfirmations.getState().entries;
    await retryConfirmation(entry!.key);
    expect(useConfirmations.getState().entries[0]?.state).toBe("unknown");
    await retryConfirmation(entry!.key);
    expect(useConfirmations.getState().entries[0]?.state).toBe("review");
    const requests = apiFetch.mock.calls.slice(1);
    expect(requests).toEqual([requests[0], requests[0], requests[0]]);
    expect(putFileToS3).toHaveBeenCalledTimes(1);
  });
});

describe("uploadFilesInChunks", () => {
  it("sends a small file in one PUT and a large one in parts, then completes and confirms", async () => {
    const small = sizedFile("a.pdf", 1 * MB);
    const large = sizedFile("hearing.mp4", 250 * MB);
    let partCalls = 0;
    putPartToS3.mockImplementation(async () => `"etag-${++partCalls}"`);
    apiFetch.mockImplementation(async (url: string) => {
      if (url.endsWith("/presign")) {
        return {
          items: [
            { key: "k-small", uploadUrl: "https://s3/small" },
            { key: "k-large", multipart: { uploadId: "up-1", partSize: 100 * MB, parts: [1, 2, 3].map((n) => ({ partNumber: n, url: `https://s3/part-${n}` })) } },
          ],
        };
      }
      if (url.endsWith("/confirm")) return [{ id: "d1" }, { id: "d2" }];
      return undefined;
    });

    const result = await uploadFilesInChunks({ files: [small, large], caseId: "c1", perFile: () => ({ folderId: "f1", category: "Evidence" }) });

    expect(result.added).toHaveLength(2);
    expect(putFileToS3).toHaveBeenCalledTimes(1);
    expect(putPartToS3).toHaveBeenCalledTimes(3);
    expect(call("/presign")![0]).toBe("/api/client/cases/c1/uploads/presign");
    expect(body(call("/multipart/complete")!)).toMatchObject({ key: "k-large", uploadId: "up-1" });
    expect(body(call("/multipart/complete")!).parts).toHaveLength(3);
    expect(body(call("/confirm")!).items[0]).toMatchObject({ key: "k-small", folderId: "f1", category: "Evidence" });
    expect(body(call("/presign")!).files[1]).toMatchObject({ fileSize: 250 * MB, folderId: "f1" });
  });

  it("presigns and confirms 50 files a request", async () => {
    const files = Array.from({ length: 120 }, (_, i) => sizedFile(`f${i}.pdf`, 10));
    apiFetch.mockImplementation(async (url: string, init: { body: string }) => {
      const sent = JSON.parse(init.body);
      if (url.endsWith("/presign")) return { items: sent.files.map((_: unknown, i: number) => ({ key: `k${i}`, uploadUrl: "u" })) };
      if (url.endsWith("/confirm")) return sent.items.map((it: { key: string }) => ({ id: it.key }));
      return undefined;
    });
    const result = await uploadFilesInChunks({ files, caseId: "c1" });
    const presigns = apiFetch.mock.calls.filter(([url]) => (url as string).endsWith("/presign"));
    expect(presigns.map((c) => body(c).files.length)).toEqual([50, 50, 20]);
    expect(result.added).toHaveLength(120);
    expect(result.failed).toEqual([]);
  });

  it("retries a failed part and releases a file that still fails", async () => {
    const file = sizedFile("hearing.mp4", 150 * MB);
    putPartToS3.mockRejectedValue(new Error("Network error uploading to storage"));
    apiFetch.mockImplementation(async (url: string) =>
      url.endsWith("/presign") ? { items: [{ key: "k1", multipart: { uploadId: "up-1", partSize: 100 * MB, parts: [{ partNumber: 1, url: "p1" }, { partNumber: 2, url: "p2" }] } }] } : undefined,
    );
    const result = await uploadFilesInChunks({ files: [file], caseId: "c1" });
    expect(result.failed).toHaveLength(1);
    expect(putPartToS3.mock.calls.length).toBeGreaterThanOrEqual(3);
    expect(body(call("/cancel")!).items).toEqual([{ key: "k1", uploadId: "up-1" }]);
    expect(call("/confirm")).toBeUndefined();
  });

  describe("a part that stored but whose ETag can't be read (ilovelawyer-api#845)", () => {
    const NOT_FINISHED = "Upload couldn't be finished. Please try again or contact support.";
    const multipart = (n: number) => ({ items: [{ key: "k1", multipart: { uploadId: "up-1", partSize: 100 * MB, parts: Array.from({ length: n }, (_, i) => ({ partNumber: i + 1, url: `p${i + 1}` })) } }] });
    const etagUnlessPart = (hidden: string) => async (url: string) => (url === hidden ? null : `"etag-${url}"`);

    beforeEach(() => {
      useSession.setState({ user: { id: "owner", role: "USER", username: "fixture", email: "fixture@example.invalid", name: "Fixture" } });
      vi.spyOn(console, "error").mockImplementation(() => undefined);
      onTestFinished(() => { useSession.getState().clear(); vi.restoreAllMocks(); });
    });

    it("isn't sent again, and goes to complete without an etag so the API reads it from ListParts", async () => {
      putPartToS3.mockImplementation(etagUnlessPart("p2"));
      apiFetch.mockImplementation(async (url: string) => (url.endsWith("/presign") ? multipart(3) : url.endsWith("/confirm") ? [{ id: "d1" }] : undefined));
      const result = await uploadFilesInChunks({ files: [sizedFile("hearing.mp4", 250 * MB)], caseId: "c1" });
      expect(result.failed).toEqual([]);
      expect(result.added).toHaveLength(1);
      expect(putPartToS3.mock.calls.map(([url]) => url).sort()).toEqual(["p1", "p2", "p3"]);
      expect(body(call("/multipart/complete")!).parts).toEqual([
        { partNumber: 1, etag: '"etag-p1"' },
        { partNumber: 2 },
        { partNumber: 3, etag: '"etag-p3"' },
      ]);
    });

    it("fails the file with plain copy when the API can't complete it, and releases the upload", async () => {
      putPartToS3.mockResolvedValue(null);
      apiFetch.mockImplementation(async (url: string) => {
        if (url.endsWith("/presign")) return multipart(2);
        if (url.endsWith("/multipart/complete")) throw new ApiError("Part 2 is missing from storage", 409);
        return undefined;
      });
      const settledFiles = vi.fn();
      const result = await uploadFilesInChunks({ files: [sizedFile("hearing.mp4", 150 * MB)], caseId: "c1", onFileSettled: settledFiles });
      expect(result.failed[0]!.reason).toBe(NOT_FINISHED);
      expect(settledFiles).toHaveBeenCalledWith(expect.anything(), "failed", NOT_FINISHED);
      expect(putPartToS3).toHaveBeenCalledTimes(2);
      expect(body(call("/cancel")!).items).toEqual([{ key: "k1", uploadId: "up-1" }]);
      expect(call("/confirm")).toBeUndefined();
    });

    it.each([
      ["a sign-in error", new ApiError("Please sign in again.", 401)],
      ["a permission error", new ApiError("You can't upload to this case.", 403)],
      ["an unexpected error", new Error("Unexpected")],
    ])("keeps %s's own message even when a part had no ETag", async (_, error) => {
      putPartToS3.mockResolvedValue(null);
      apiFetch.mockImplementation(async (url: string) => {
        if (url.endsWith("/presign")) return multipart(2);
        if (url.endsWith("/multipart/complete")) throw error;
        return undefined;
      });
      const result = await uploadFilesInChunks({ files: [sizedFile("hearing.mp4", 150 * MB)], caseId: "c1" });
      expect(result.failed[0]!.reason).toBe(error.message);
    });

    it("gives the plain copy for a refusal even when every part had its ETag", async () => {
      putPartToS3.mockImplementation(etagUnlessPart("none"));
      apiFetch.mockImplementation(async (url: string) => {
        if (url.endsWith("/presign")) return multipart(2);
        if (url.endsWith("/multipart/complete")) throw new ApiError("Part 2 is missing from storage", 409, "MULTIPART_INCOMPLETE");
        return undefined;
      });
      const result = await uploadFilesInChunks({ files: [sizedFile("hearing.mp4", 150 * MB)], caseId: "c1" });
      expect(result.failed[0]!.reason).toBe(NOT_FINISHED);
    });

    it("still retries a part whose PUT failed (5xx) up to 3 times, then completes", async () => {
      let p1 = 0;
      putPartToS3.mockImplementation(async (url: string) => {
        if (url === "p1" && ++p1 < 3) throw new Error("Upload to storage failed (503)");
        return `"etag-${url}"`;
      });
      apiFetch.mockImplementation(async (url: string) => (url.endsWith("/presign") ? multipart(2) : url.endsWith("/confirm") ? [{ id: "d1" }] : undefined));
      const result = await uploadFilesInChunks({ files: [sizedFile("hearing.mp4", 150 * MB)], caseId: "c1" });
      expect(result.failed).toEqual([]);
      expect(p1).toBe(3);
      expect(body(call("/multipart/complete")!).parts).toEqual([{ partNumber: 1, etag: '"etag-p1"' }, { partNumber: 2, etag: '"etag-p2"' }]);
    });
  });

  describe("completing a multipart upload when S3 is briefly unavailable (ET06, ilovelawyer-api#845)", () => {
    const NOT_FINISHED = "Upload couldn't be finished. Please try again or contact support.";
    const retryable = (retryAfterSeconds?: number) => new ApiError("Something went wrong on our side. Try again in a moment.", 503, "MULTIPART_RETRYABLE", {}, retryAfterSeconds);
    /** Fails complete with each of `failures` in turn, then succeeds. */
    function serve(failures: Error[]) {
      let completes = 0;
      putPartToS3.mockImplementation(async (url: string) => `"etag-${url}"`);
      apiFetch.mockImplementation(async (url: string) => {
        if (url.endsWith("/presign")) return { items: [{ key: "k1", multipart: { uploadId: "up-1", partSize: 100 * MB, parts: [{ partNumber: 1, url: "p1" }, { partNumber: 2, url: "p2" }] } }] };
        if (url.endsWith("/multipart/complete")) {
          const failure = failures[completes++];
          if (failure) throw failure;
          return undefined;
        }
        if (url.endsWith("/confirm")) return [{ id: "d1" }];
        return undefined;
      });
    }
    const completes = () => apiFetch.mock.calls.filter(([url]) => (url as string).endsWith("/multipart/complete"));
    const upload = () => uploadFilesInChunks({ files: [sizedFile("hearing.mp4", 150 * MB)], caseId: "c1" });

    beforeEach(() => {
      useSession.setState({ user: { id: "owner", role: "USER", username: "fixture", email: "fixture@example.invalid", name: "Fixture" } });
      vi.spyOn(console, "error").mockImplementation(() => undefined);
      onTestFinished(() => { useSession.getState().clear(); vi.restoreAllMocks(); });
    });

    it("retries complete after a 503 on the same grant, without sending a part again or releasing it", async () => {
      serve([retryable()]);
      const result = await upload();
      expect(result.failed).toEqual([]);
      expect(result.added).toHaveLength(1);
      expect(completes()).toHaveLength(2);
      expect(completes().map(body)).toEqual([body(completes()[0]!), body(completes()[0]!)]);
      expect(body(completes()[1]!)).toMatchObject({ key: "k1", uploadId: "up-1" });
      expect(putPartToS3).toHaveBeenCalledTimes(2);
      expect(call("/cancel")).toBeUndefined();
      expect(retryDelays).toEqual([1000]);
    });

    it("fails the file with the plain copy after four 503s, then releases it", async () => {
      serve([retryable(), retryable(), retryable(), retryable()]);
      const result = await upload();
      expect(result.failed[0]!.reason).toBe(NOT_FINISHED);
      expect(completes()).toHaveLength(4);
      expect(retryDelays).toEqual([1000, 2000, 4000]);
      expect(putPartToS3).toHaveBeenCalledTimes(2);
      expect(body(call("/cancel")!).items).toEqual([{ key: "k1", uploadId: "up-1" }]);
      expect(call("/confirm")).toBeUndefined();
    });

    it("fails at once on a 409 and releases the upload", async () => {
      serve([new ApiError("Part 2 is missing from storage", 409, "MULTIPART_INCOMPLETE")]);
      const result = await upload();
      expect(result.failed[0]!.reason).toBe(NOT_FINISHED);
      expect(completes()).toHaveLength(1);
      expect(retryDelays).toEqual([]);
      expect(body(call("/cancel")!).items).toEqual([{ key: "k1", uploadId: "up-1" }]);
    });

    it("retries complete after a network error", async () => {
      serve([new ApiError("Couldn't reach ilovelawyer. Check your connection and try again.", 0)]);
      const result = await upload();
      expect(result.added).toHaveLength(1);
      expect(completes()).toHaveLength(2);
      expect(call("/cancel")).toBeUndefined();
    });

    it("keeps the connection message when complete stays unreachable", async () => {
      const offline = new ApiError("Couldn't reach ilovelawyer. Check your connection and try again.", 0);
      serve([offline, offline, offline, offline]);
      const result = await upload();
      expect(result.failed[0]!.reason).toBe(offline.message);
      expect(completes()).toHaveLength(4);
    });

    it("waits as long as Retry-After says, up to 8 seconds", async () => {
      serve([retryable(3), retryable(60)]);
      const result = await upload();
      expect(result.added).toHaveLength(1);
      expect(retryDelays).toEqual([3000, 8000]);
    });

    it("doesn't retry once the session has ended, and keeps the sign-in message", async () => {
      const ended = new ApiError("Your session has ended. Sign in again.", 503);
      serve([ended]);
      const original = apiFetch.getMockImplementation()!;
      apiFetch.mockImplementation(async (url: string, init: unknown) => {
        if (url.endsWith("/multipart/complete")) useSession.getState().clear();
        return original(url, init);
      });
      const result = await upload();
      expect(result.failed[0]!.reason).toBe(ended.message);
      expect(completes()).toHaveLength(1);
      expect(retryDelays).toEqual([]);
    });

    it("passes the upload's cancel signal to complete", async () => {
      serve([]);
      const controller = new AbortController();
      await uploadFilesInChunks({ files: [sizedFile("hearing.mp4", 150 * MB)], caseId: "c1", signal: controller.signal });
      expect(completes()[0]![1]).toMatchObject({ signal: controller.signal });
    });

    it("keeps a sign-in error's own message and doesn't retry it", async () => {
      serve([new ApiError("Please sign in again.", 401)]);
      const result = await upload();
      expect(result.failed[0]!.reason).toBe("Please sign in again.");
      expect(completes()).toHaveLength(1);
    });
  });

  describe("sizes around the multipart threshold (the API decides; the client follows its presign)", () => {
    it.each([
      ["just under 100 MB", 100 * MB - 1],
      ["exactly 100 MB", 100 * MB],
    ])("%s goes up in one PUT", async (_, size) => {
      apiFetch.mockImplementation(async (url: string) => (url.endsWith("/presign") ? { items: [{ key: "k1", uploadUrl: "u1" }] } : [{ id: "d1" }]));
      const result = await uploadFilesInChunks({ files: [sizedFile("a.mp4", size)], caseId: "c1" });
      expect(result.added).toHaveLength(1);
      expect(putFileToS3).toHaveBeenCalledTimes(1);
      expect(putPartToS3).not.toHaveBeenCalled();
      expect(body(call("/presign")!).files[0].fileSize).toBe(size);
    });

    it.each([
      ["just over 100 MB", 100 * MB + 1, 2],
      ["about 1 GB", 1024 * MB, 11],
    ])("%s goes up in parts that cover the file exactly", async (_, size, partCount) => {
      putPartToS3.mockImplementation(async (url: string) => `"etag-${url}"`);
      const parts = Array.from({ length: partCount }, (_, i) => ({ partNumber: i + 1, url: `p${i + 1}` }));
      apiFetch.mockImplementation(async (url: string) =>
        url.endsWith("/presign") ? { items: [{ key: "k1", multipart: { uploadId: "up-1", partSize: 100 * MB, parts } }] } : url.endsWith("/confirm") ? [{ id: "d1" }] : undefined);
      const result = await uploadFilesInChunks({ files: [sizedFile("a.mp4", size)], caseId: "c1" });
      expect(result.added).toHaveLength(1);
      const sizes = putPartToS3.mock.calls.map(([, blob]) => (blob as Blob).size);
      expect(sizes.reduce((a, b) => a + b, 0)).toBe(size);
      expect(sizes.slice(0, -1).every((s) => s === 100 * MB)).toBe(true);
      expect(body(call("/multipart/complete")!).parts).toHaveLength(partCount);
    });

    it("presigns 3.1 GB across 5 files in one request, with no client-side byte limit per request", async () => {
      const sizes = [1024, 1024, 512, 512, 102.4].map((mb) => Math.round(mb * MB));
      apiFetch.mockImplementation(async (url: string) =>
        url.endsWith("/presign") ? { items: sizes.map((_, i) => ({ key: `k${i}`, uploadUrl: `u${i}` })) } : sizes.map((_, i) => ({ id: `d${i}` })));
      const result = await uploadFilesInChunks({ files: sizes.map((s, i) => sizedFile(`f${i}.mp4`, s)), caseId: "c1" });
      const presigns = apiFetch.mock.calls.filter(([url]) => (url as string).endsWith("/presign"));
      expect(presigns).toHaveLength(1);
      expect(body(presigns[0]!).files.reduce((a: number, f: { fileSize: number }) => a + f.fileSize, 0)).toBeGreaterThan(3.1 * 1000 * MB);
      expect(result.added).toHaveLength(5);
    });
  });

  it("fails the chunk the API refuses, with its message", async () => {
    apiFetch.mockRejectedValue(new Error("You can't upload to this case."));
    const result = await uploadFilesInChunks({ files: [sizedFile("a.pdf", 1)], caseId: "c1" });
    expect(result.failed[0]!.reason).toBe("You can't upload to this case.");
  });
});

describe("Documents picker and drop", () => {
  const file = (name: string, content = name) => new File([content], name, { lastModified: 123 });

  it.each([["drop", "picker"], ["picker", "drop"]] as const)(
    "reserves the %s before consent so the overlapping %s cannot upload again",
    async (first, second) => {
      const selection = new DocumentUploadSelection();
      selection.openPicker();
      let agree!: () => void;
      const consent = new Promise<void>((resolve) => { agree = resolve; });
      apiFetch.mockImplementation(async (url: string) => url.endsWith("/presign")
        ? { items: [{ key: "a", uploadUrl: "url-a" }, { key: "b", uploadUrl: "url-b" }] }
        : [{ id: "a" }, { id: "b" }]);
      const upload = vi.fn(async (files: File[]) => {
        await consent;
        const result = await uploadFilesInChunks({ files, caseId: "synthetic" });
        return result.failed.map((f) => f.file);
      });
      const pending = selection.add([file("a.txt"), file("b.txt")], first, upload);
      await selection.add([file("b.txt"), file("a.txt")], second, upload);
      expect(upload).toHaveBeenCalledTimes(1);
      expect(apiFetch).not.toHaveBeenCalled();
      agree();
      await pending;
      expect(apiFetch.mock.calls.map(([path]) => path.split("/").pop())).toEqual(["presign", "confirm"]);
      expect(putFileToS3).toHaveBeenCalledTimes(2);
      expect(body(call("/confirm")!).items.map((item: { name: string }) => item.name)).toEqual(["a.txt", "b.txt"]);
    },
  );

  it("keeps successful drops until the dialog closes and retries only the failed same-name file", async () => {
    const selection = new DocumentUploadSelection();
    selection.openPicker();
    const prefix = "a".repeat(256 * 1024);
    const good = file("same.txt", prefix + "A");
    const bad = file("same.txt", prefix + "B");
    await selection.add([good, bad], "drop", async () => [bad]);
    const upload = vi.fn<(files: File[]) => Promise<File[]>>().mockResolvedValue([]);
    const retry = file("same.txt", prefix + "B");
    await selection.add([retry, file("same.txt", prefix + "A")], "picker", upload);
    expect(upload.mock.calls[0]![0]).toHaveLength(1);
    expect(upload.mock.calls[0]![0][0]).toBe(retry);
    selection.openPicker();
    await selection.add([good], "picker", upload);
    expect(upload.mock.calls[1]![0]).toEqual([good]);
  });

  it("leaves fresh files in a partially overlapping input and accepts the same file in another destination", async () => {
    const selection = new DocumentUploadSelection();
    selection.openPicker();
    const upload = vi.fn<(files: File[]) => Promise<File[]>>().mockResolvedValue([]);
    await selection.add([file("a.txt")], "drop", upload);
    const other = new DocumentUploadSelection();
    await other.add([file("a.txt")], "picker", upload);
    await selection.add([file("a.txt"), file("b.txt")], "picker", upload);
    expect(upload.mock.calls.map(([files]) => files.map((f) => f.name))).toEqual([["a.txt"], ["a.txt"], ["b.txt"]]);
  });

  it("starts a fresh selection when the user cancels and reopens the picker during an upload", async () => {
    const selection = new DocumentUploadSelection();
    selection.openPicker();
    let finish!: (failed: File[]) => void;
    const underway = new Promise<File[]>((resolve) => { finish = resolve; });
    const drop = selection.add([file("a.txt")], "drop", () => underway);
    selection.closePicker();
    selection.openPicker();
    const upload = vi.fn<(files: File[]) => Promise<File[]>>().mockResolvedValue([]);
    await selection.add([file("a.txt")], "picker", upload);
    expect(upload).toHaveBeenCalledTimes(1);
    finish([]);
    await drop;
  });
});

describe("runTrackedUpload", () => {
  const settleAll = (files: File[], hooks: UploadHooks, bad?: File): UploadResult => {
    files.forEach((f) => hooks.onFileSettled?.(f, f === bad ? "failed" : "done", f === bad ? "boom" : undefined));
    return { added: [], failed: files.includes(bad!) ? [{ file: bad!, name: bad!.name, reason: "boom" }] : [] };
  };

  it("shows the upload in the panel and offers Retry for the files that failed", async () => {
    const ok = sizedFile("ok.pdf", 10);
    const bad = sizedFile("bad.pdf", 20);
    const run = vi.fn(async (files: File[], hooks: UploadHooks) => settleAll(files, hooks, bad));

    await runTrackedUpload({ label: "2", files: [ok, bad], run });

    const [batch] = useUploadsStore.getState().batches;
    expect(batchTotals(batch!)).toMatchObject({ done: 1, failed: 1, active: false });
    batch!.retry!();
    await vi.waitFor(() => expect(run).toHaveBeenCalledTimes(2));
    expect(run.mock.calls[1]![0]).toEqual([bad]);
  });

  it("works where crypto.randomUUID is missing (plain HTTP on a non-localhost host)", async () => {
    const original = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(globalThis.crypto), "randomUUID");
    Object.defineProperty(globalThis.crypto, "randomUUID", { value: undefined, configurable: true });
    onTestFinished(() => {
      delete (globalThis.crypto as { randomUUID?: unknown }).randomUUID;
      if (original && !("randomUUID" in globalThis.crypto)) Object.defineProperty(globalThis.crypto, "randomUUID", original);
    });
    const file = sizedFile("a.pdf", 10);
    await runTrackedUpload({ label: "a.pdf", files: [file], run: async (files, hooks) => settleAll(files, hooks) });
    expect(batchTotals(useUploadsStore.getState().batches[0]!)).toMatchObject({ done: 1, failed: 0 });
  });

  it("cancels: the panel's Cancel aborts the signal and offers no Retry", async () => {
    const file = sizedFile("a.pdf", 10);
    const run = (files: File[], hooks: UploadHooks) =>
      new Promise<UploadResult>((resolve) => {
        hooks.signal!.addEventListener("abort", () => resolve({ added: [], failed: files.map((f) => ({ file: f, name: f.name, reason: "Cancelled" })) }));
      });
    const done = runTrackedUpload({ label: "a.pdf", files: [file], run });
    useUploadsStore.getState().batches[0]!.cancel!();
    await done;
    const [batch] = useUploadsStore.getState().batches;
    expect(batch!.retry).toBeUndefined();
    expect(batchTotals(batch!).active).toBe(false);
  });
});

describe("uploadAll (New case)", () => {
  it("makes a picked folder's tree, files each file into its folder and skips AI for it", async () => {
    const { files } = collectFromFileList([pickedFile("Evidence/2024/a.pdf"), pickedFile("Evidence/a.pdf")]);
    const loose = new File(["x"], "loose.pdf");
    apiFetch.mockImplementation(async (url: string, init: { body: string }) => {
      const sent = JSON.parse(init.body);
      if (url.endsWith("/folders/tree")) return { folders: { Evidence: "f-ev", "Evidence/2024": "f-24" } };
      if (url.endsWith("/presign")) return { items: sent.files.map((_: unknown, i: number) => ({ key: `k${i}`, uploadUrl: "u" })) };
      if (url.endsWith("/confirm")) return sent.items.map((it: { key: string }) => ({ id: it.key }));
      return undefined;
    });

    const notUploaded = await uploadAll("c1", [...files.map((f) => f.file), loose]);

    expect(notUploaded).toEqual([]);
    expect(body(call("/folders/tree")!)).toEqual({ parentId: null, paths: ["Evidence/2024", "Evidence"] });
    expect(body(call("/confirm")!).items.map((i: { name: string; folderId?: string; category?: string }) => [i.name, i.folderId, i.category])).toEqual([
      ["a.pdf", "f-24", "Evidence"],
      ["a.pdf", "f-ev", "Evidence"],
      ["loose.pdf", undefined, undefined],
    ]);
  });

  it("uploads loose files without making folders", async () => {
    apiFetch.mockImplementation(async (url: string, init: { body: string }) => {
      const sent = JSON.parse(init.body);
      if (url.endsWith("/presign")) return { items: sent.files.map(() => ({ key: "k", uploadUrl: "u" })) };
      if (url.endsWith("/confirm")) return [{ id: "d1" }];
      return undefined;
    });
    await uploadAll("c1", [new File(["x"], "a.pdf")]);
    expect(call("/folders/tree")).toBeUndefined();
  });
});
