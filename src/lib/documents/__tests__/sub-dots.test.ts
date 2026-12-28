import { describe, expect, it } from "vitest";
import { subDotOffsets } from "../sub-dots";

describe("subDotOffsets", () => {
  it("gives no small dots for a document of 0 or 1 page", () => {
    expect(subDotOffsets(0, 10)).toEqual([]);
    expect(subDotOffsets(1, 10)).toEqual([]);
  });

  it("gives one small dot for each page past the first", () => {
    expect(subDotOffsets(5, 10)).toHaveLength(4);
  });

  it("stops at 12", () => {
    expect(subDotOffsets(40, 10)).toHaveLength(12);
    expect(subDotOffsets(40, 10, 6)).toHaveLength(6);
  });

  it("keeps every small dot outside the document's own dot", () => {
    for (const p of subDotOffsets(13, 10)) expect(Math.hypot(p.x, p.y)).toBeGreaterThanOrEqual(10);
  });

  it("places the same dots each time, so they don't jump between frames", () => {
    expect(subDotOffsets(7, 8)).toEqual(subDotOffsets(7, 8));
  });
});
