import { describe, expect, it } from "vitest";
import {
  COLOR_SLOTS,
  COLOR_TEMPLATES,
  DEFAULT_GRAPH_COLORS,
  colorAt,
  paletteOf,
  parseGraphColors,
  withSlotColor,
} from "../graph-colors";

describe("graph colour templates", () => {
  it("gives every template ten different colours", () => {
    for (const colors of Object.values(COLOR_TEMPLATES)) {
      expect(colors).toHaveLength(COLOR_SLOTS);
      expect(new Set(colors).size).toBe(COLOR_SLOTS);
    }
  });
});

describe("parseGraphColors", () => {
  it("falls back to the defaults for nothing or something broken", () => {
    expect(parseGraphColors(null)).toEqual(DEFAULT_GRAPH_COLORS);
    expect(parseGraphColors("{not json")).toEqual(DEFAULT_GRAPH_COLORS);
    expect(parseGraphColors("[1]")).toEqual(DEFAULT_GRAPH_COLORS);
  });

  it("keeps a known template and the valid custom colours", () => {
    const parsed = parseGraphColors(JSON.stringify({ template: "ocean", custom: ["#ABCDEF", "red", 3] }));
    expect(parsed.template).toBe("ocean");
    expect(parsed.custom[0]).toBe("#abcdef");
    expect(parsed.custom[1]).toBe(DEFAULT_GRAPH_COLORS.custom[1]);
    expect(parsed.custom).toHaveLength(COLOR_SLOTS);
  });

  it("drops an unknown template", () => {
    expect(parseGraphColors(JSON.stringify({ template: "neon" })).template).toBe(DEFAULT_GRAPH_COLORS.template);
  });
});

describe("colours in use", () => {
  it("reads the template's set, or the viewer's own", () => {
    expect(paletteOf({ template: "earth", custom: DEFAULT_GRAPH_COLORS.custom })).toBe(COLOR_TEMPLATES.earth);
    const custom = Array.from({ length: COLOR_SLOTS }, () => "#111111");
    expect(paletteOf({ template: "custom", custom })).toBe(custom);
  });

  it("wraps past the last colour and leaves no group blank", () => {
    const palette = COLOR_TEMPLATES.classic;
    expect(colorAt(palette, 0)).toBe(palette[0]);
    expect(colorAt(palette, COLOR_SLOTS + 2)).toBe(palette[2]);
    expect(colorAt(palette, -1)).toBe("");
  });

  it("turns the set in use into the viewer's own when one colour changes", () => {
    const next = withSlotColor({ template: "vivid", custom: DEFAULT_GRAPH_COLORS.custom }, 3, "#00FF00");
    expect(next.template).toBe("custom");
    expect(next.custom).toEqual(COLOR_TEMPLATES.vivid.map((c, i) => (i === 3 ? "#00ff00" : c)));
  });

  it("ignores a bad colour or place", () => {
    expect(withSlotColor(DEFAULT_GRAPH_COLORS, 2, "blue")).toBe(DEFAULT_GRAPH_COLORS);
    expect(withSlotColor(DEFAULT_GRAPH_COLORS, COLOR_SLOTS, "#000000")).toBe(DEFAULT_GRAPH_COLORS);
  });
});
