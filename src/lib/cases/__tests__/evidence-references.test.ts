import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "@/lib/api/fetch";
import { addReference, editReference, matchingReferences, type EvidenceReference } from "../evidence-references";

vi.mock("@/lib/api/fetch", () => ({ apiFetch: vi.fn() }));
const api = vi.mocked(apiFetch);
const row: EvidenceReference = { id: "held-id", label: "Receipt", heldBy: "Witness Lee", note: "March payment", documentId: null, state: "AWAITING_ORIGINAL", revision: 3 };
beforeEach(() => api.mockReset());

describe("held evidence", () => {
  it("reuses the create identity on retry and attaches a confirmed document to that versioned row", async () => {
    const fields = { label: row.label, heldBy: row.heldBy, note: row.note };
    api.mockRejectedValueOnce(new Error("response lost"));
    await expect(addReference("case", row.id, fields)).rejects.toThrow();
    await addReference("case", row.id, fields);
    expect(api.mock.calls[1]).toEqual(api.mock.calls[0]);
    await editReference("case", row, { documentId: "confirmed-original" });
    expect(api.mock.lastCall).toEqual(["/api/client/cases/case/evidence/references/held-id", {
      method: "PATCH", body: JSON.stringify({ documentId: "confirmed-original", revision: 3 }),
    }]);
  });
  it("matches the client's label, holder and note independently of original availability", () => {
    for (const search of [" receipt ", "witness lee", "MARCH PAYMENT", ""]) expect(matchingReferences([row], search)).toEqual([row]);
    expect(matchingReferences([row], "other")).toEqual([]);
  });
});
