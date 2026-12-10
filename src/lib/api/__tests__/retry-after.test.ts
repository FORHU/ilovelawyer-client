import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, apiFetch } from "@/lib/api/fetch";

// apiFetch carries a readable Retry-After on its ApiError, for callers that back off (a multipart
// upload's complete, ilovelawyer-api#845).
describe("Retry-After on an ApiError", () => {
  afterEach(() => vi.unstubAllGlobals());

  const failWith = async (headers: Record<string, string>) => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ code: "MULTIPART_RETRYABLE" }), { status: 503, headers })));
    return apiFetch("/api/client/cases/c1/uploads/multipart/complete", { method: "POST", body: "{}" }).catch((err: unknown) => err as ApiError);
  };

  it("reads whole seconds", async () => {
    const err = await failWith({ "Retry-After": "2" });
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 503, code: "MULTIPART_RETRYABLE", retryAfterSeconds: 2 });
  });

  it.each([[{}], [{ "Retry-After": "Wed, 21 Oct 2026 07:28:00 GMT" }], [{ "Retry-After": "soon" }]])("leaves it out when it's missing or not seconds (%j)", async (headers) => {
    const err = await failWith(headers);
    expect(err).toMatchObject({ status: 503, retryAfterSeconds: undefined });
  });
});
