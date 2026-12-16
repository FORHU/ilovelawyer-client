import { describe, expect, it } from "vitest";
import { skipOffMap, type BriefingState } from "../briefing-bar";

const steps = ["a", "b", "c"].map((itemId) => ({ itemId, kind: "new" as const, title: itemId, days: null }));
const at = (index: number, paused = false): BriefingState => ({ steps, index, paused });

describe("skipping briefing steps whose item left the map", () => {
  it("keeps the same state while the step's item is on the map", () => {
    const state = at(0);
    expect(skipOffMap(state, () => true)).toBe(state);
  });

  it("moves on to the next step still on the map, shown as usual while playing", () => {
    expect(skipOffMap(at(0), (k) => k !== "a" && k !== "b")).toEqual({ ...at(2), quiet: false });
  });

  it("while paused it moves on quietly, so the open panel and the camera stay", () => {
    expect(skipOffMap(at(0, true), (k) => k !== "a")).toEqual({ ...at(1, true), quiet: true });
  });

  it("ends the briefing when no later step is on the map", () => {
    expect(skipOffMap(at(1), (k) => k === "a")).toBeNull();
  });
});
