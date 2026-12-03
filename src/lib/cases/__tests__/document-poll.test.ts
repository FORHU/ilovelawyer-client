import { describe, it, expect } from "vitest";
import { documentPollMs } from "../queries";
import type { CaseDocument } from "@/lib/types";

const withStatuses = (...statuses: CaseDocument["status"][]) => ({
  documents: statuses.map((status, i) => ({ id: String(i), status }) as CaseDocument),
});

describe("documentPollMs", () => {
  it("checks often while a document is being read", () => {
    expect(documentPollMs(withStatuses("READY", "PENDING", "FAILED"))).toBe(4000);
  });

  it("checks slowly while one couldn't be read, so the API's next read of it shows (#192)", () => {
    expect(documentPollMs(withStatuses("READY", "FAILED"))).toBe(60_000);
  });

  it("stops once every document is read, or before the case loads", () => {
    expect(documentPollMs(withStatuses("READY"))).toBe(false);
    expect(documentPollMs(undefined)).toBe(false);
  });
});
