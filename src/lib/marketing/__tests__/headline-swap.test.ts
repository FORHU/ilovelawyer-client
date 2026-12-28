import { describe, expect, it } from "vitest";
import { headlineSwap } from "../headline-swap";

describe("headlineSwap", () => {
  it("starts the incoming headline only once the outgoing one has gone", () => {
    const swap = headlineSwap(false);
    expect(swap.out.duration).toBeGreaterThan(0);
    expect(swap.in.duration).toBeGreaterThan(0);
    expect(swap.in.delay).toBeGreaterThanOrEqual(swap.out.duration);
  });

  it("is instant with reduced motion", () => {
    const swap = headlineSwap(true);
    expect([swap.out.duration, swap.in.delay, swap.in.duration]).toEqual([0, 0, 0]);
  });
});
