import { describe, expect, it } from "vitest";
import {
  DEFAULT_GRAPH_SETTINGS,
  GRAPH_SETTING_RANGES,
  labelOpacity,
  labelThreshold,
  layoutForces,
  parseGraphSettings,
  withAlpha,
} from "../graph-settings";

describe("parseGraphSettings", () => {
  it("gives the defaults for nothing stored or a broken value", () => {
    expect(parseGraphSettings(null)).toEqual(DEFAULT_GRAPH_SETTINGS);
    expect(parseGraphSettings("{not json")).toEqual(DEFAULT_GRAPH_SETTINGS);
    expect(parseGraphSettings("[1,2]")).toEqual(DEFAULT_GRAPH_SETTINGS);
  });

  it("keeps stored values, clamps out-of-range ones and ignores the wrong type", () => {
    const settings = parseGraphSettings(JSON.stringify({ nodeSize: 2, linkThickness: 99, repelForce: -1, textFade: "high", other: 5 }));
    expect(settings.nodeSize).toBe(2);
    expect(settings.linkThickness).toBe(GRAPH_SETTING_RANGES.linkThickness.max);
    expect(settings.repelForce).toBe(GRAPH_SETTING_RANGES.repelForce.min);
    expect(settings.textFade).toBe(DEFAULT_GRAPH_SETTINGS.textFade);
    expect(settings).not.toHaveProperty("other");
  });
});

describe("forces and fading", () => {
  it("turns stronger sliders into stronger ForceAtlas2 forces", () => {
    const weak = layoutForces({ centerForce: 0, repelForce: 0, linkForce: 0 });
    const strong = layoutForces({ centerForce: 1, repelForce: 1, linkForce: 1 });
    expect(strong.gravity).toBeGreaterThan(weak.gravity);
    expect(strong.scalingRatio).toBeGreaterThan(weak.scalingRatio);
    expect(strong.edgeWeightInfluence).toBeGreaterThan(weak.edgeWeightInfluence);
    expect(weak.gravity).toBeGreaterThan(0);
  });

  it("shows names at smaller sizes as the text-fade slider goes up", () => {
    expect(labelThreshold(1)).toBeLessThan(labelThreshold(0));
  });

  it("fades a name in over a few pixels above the threshold", () => {
    expect(labelOpacity(5, 10)).toBe(0);
    expect(labelOpacity(11, 10)).toBeGreaterThan(0);
    expect(labelOpacity(11, 10)).toBeLessThan(1);
    expect(labelOpacity(20, 10)).toBe(1);
  });

  it("adds an alpha to #rrggbb colours only", () => {
    expect(withAlpha("#ffffff", 0.5)).toBe("#ffffff80");
    expect(withAlpha("#000000", 0)).toBe("#00000000");
    expect(withAlpha("rgb(1, 2, 3)", 0.5)).toBe("rgb(1, 2, 3)");
  });
});
