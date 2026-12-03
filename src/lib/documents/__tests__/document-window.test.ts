import { describe, expect, it } from "vitest";
import { DOCUMENT_BATCH_SIZE, documentWindowLimit } from "../document-window";

const rows = Array.from({ length: 295 }, (_, index) => ({ id: `document-${index}` }));
const largeWindow = { viewKey: "original view", limit: 90 };

describe("incremental Documents view", () => {
  it("keeps loaded batches during data refresh and resets when the search, filter, sort or case changes", () => {
    expect(documentWindowLimit(largeWindow, "original view", rows)).toBe(90);
    expect(documentWindowLimit(largeWindow, "new view", rows)).toBe(DOCUMENT_BATCH_SIZE);
  });

  it("renders the batch containing an offscreen linked original on the first render with its data", () => {
    expect(documentWindowLimit(largeWindow, "new view", [], "document-150")).toBe(30);
    expect(documentWindowLimit(largeWindow, "new view", rows, "document-150")).toBe(180);
    expect(documentWindowLimit(largeWindow, "new view", rows, "document-149")).toBe(150);
    expect(documentWindowLimit(largeWindow, "original view", rows, "document-3")).toBe(90);
  });
});
