import { describe, expect, it } from "vitest";
import { coverRect } from "../thumb-crop";

const PREVIEW = { width: 520, height: 400 };

describe("coverRect", () => {
  it("keeps a tall screenshot from its top", () => {
    const at = coverRect({ width: 1080, height: 2340 }, PREVIEW);
    expect(at.y).toBe(0);
    expect(at.width).toBeCloseTo(520);
    expect(at.height).toBeGreaterThan(400);
    expect(at.x).toBeCloseTo(0);
  });

  it("crops a wide photo from its middle", () => {
    const at = coverRect({ width: 4000, height: 2000 }, PREVIEW);
    expect(at.height).toBeCloseTo(400);
    expect(at.width).toBeCloseTo(800);
    expect(at.x).toBeCloseTo(-140);
    expect(at.y).toBeCloseTo(0);
  });

  it("centres a landscape photo a little taller than the preview", () => {
    const at = coverRect({ width: 1200, height: 1000 }, PREVIEW);
    expect(at.width).toBeCloseTo(520);
    expect(at.y).toBeCloseTo((400 - at.height) / 2);
    expect(at.y).toBeLessThan(0);
  });

  it("always fills the preview", () => {
    for (const source of [{ width: 300, height: 300 }, { width: 50, height: 900 }, { width: 900, height: 50 }]) {
      const at = coverRect(source, PREVIEW);
      expect(at.x).toBeLessThanOrEqual(0);
      expect(at.y).toBeLessThanOrEqual(0);
      expect(at.x + at.width).toBeGreaterThanOrEqual(520 - 1e-9);
      expect(at.y + at.height).toBeGreaterThanOrEqual(400 - 1e-9);
    }
  });
});
