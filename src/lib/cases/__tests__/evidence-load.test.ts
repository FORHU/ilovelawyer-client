import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, apiFetch } from "@/lib/api/fetch";
import { evidenceErrorMessage, loadEvidence, type EvidenceState } from "../evidence";

vi.mock("@/lib/api/fetch", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/api/fetch")>()), apiFetch: vi.fn() }));
afterEach(() => vi.resetAllMocks());

const state: EvidenceState = { suggestions: [], added: 0, open: 0 };

describe("loadEvidence (#412)", () => {
  it("reads the suggestions a case already has, without starting them again", async () => {
    vi.mocked(apiFetch).mockResolvedValueOnce(state);
    await expect(loadEvidence("c1")).resolves.toBe(state);
    expect(apiFetch).toHaveBeenCalledTimes(1);
    expect(apiFetch).toHaveBeenCalledWith("/api/client/cases/c1/evidence-suggestions");
  });

  it("starts them once when the case has none yet", async () => {
    vi.mocked(apiFetch).mockResolvedValueOnce(null).mockResolvedValueOnce(state);
    await expect(loadEvidence("c1")).resolves.toBe(state);
    expect(apiFetch).toHaveBeenLastCalledWith("/api/client/cases/c1/evidence-suggestions", { method: "POST", body: "{}" });
  });
});

describe("evidenceErrorMessage (#412)", () => {
  it("says why the suggestions failed: AI use off, too many tries, or anything else", () => {
    expect(evidenceErrorMessage(new ApiError("x", 403, "CONSENT_REQUIRED", { purpose: "AI_PROCESSING" }))).toMatch(/allow AI use/);
    expect(evidenceErrorMessage(new ApiError("x", 429, "EVIDENCE_RATE_LIMITED"))).toMatch(/a lot just now/);
    expect(evidenceErrorMessage(new ApiError("x", 429))).toMatch(/a lot just now/);
    expect(evidenceErrorMessage(new ApiError("x", 502, "EVIDENCE_FAILED"))).toMatch(/couldn’t suggest anything/);
    expect(evidenceErrorMessage(new Error("offline"))).toMatch(/couldn’t suggest anything/);
  });
});
