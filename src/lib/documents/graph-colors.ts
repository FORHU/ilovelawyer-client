// The graph's group colours: a template picked from a few ready-made sets, or the viewer's own set,
// kept per browser like the other graph settings. Every set has the same ten places; a group takes the
// colour at its place (the eleventh group starts the set again).

/** How many colours each set has. */
export const COLOR_SLOTS = 10;

/** The ready-made sets. Each keeps its ten colours apart from each other on both a light and a dark page. */
export const COLOR_TEMPLATES = {
  classic: ["#4e79a7", "#e8853b", "#59a14f", "#d65a5c", "#5fa8a3", "#a173a0", "#c9a227", "#9c755f", "#d37295", "#7f8fa6"],
  vivid: ["#2f6fdf", "#f28c28", "#23a455", "#e5484d", "#12a5bd", "#8e5bd6", "#e2b007", "#c4682c", "#e0559a", "#5f7391"],
  soft: ["#7ea6d8", "#f0ac76", "#8bcb86", "#e98d8f", "#80c9c3", "#bb9fd4", "#e3c868", "#c3a185", "#eba1c4", "#a3afc0"],
  earth: ["#8c6d46", "#c0703a", "#6b8f47", "#a84a3c", "#4f8a83", "#7d6a96", "#c49a2c", "#9b7b5c", "#b0607a", "#7c8572"],
  ocean: ["#1f5f99", "#2a9d8f", "#5e60ce", "#3fb6d8", "#0a7cc0", "#7b9acc", "#3a7d6b", "#6a4c93", "#56a3e0", "#8aa1b1"],
  /** Okabe–Ito, with two of Paul Tol's in place of its black and yellow-on-white. */
  colorblind: ["#0072b2", "#e69f00", "#009e73", "#d55e00", "#56b4e9", "#cc79a7", "#b9a400", "#882255", "#44aa99", "#999999"],
} as const satisfies Record<string, readonly string[]>;

export type ReadyTemplate = keyof typeof COLOR_TEMPLATES;
export type ColorTemplate = ReadyTemplate | "custom";

export const READY_TEMPLATES = Object.keys(COLOR_TEMPLATES) as ReadyTemplate[];

export interface GraphColors {
  template: ColorTemplate;
  /** The viewer's own set, used when the template is "custom"; kept when another is picked, to come back to. */
  custom: string[];
}

export const DEFAULT_GRAPH_COLORS: GraphColors = { template: "classic", custom: [...COLOR_TEMPLATES.classic] };

export const GRAPH_COLORS_STORAGE_KEY = "ilovelawyer.graph-colors.v1";

const HEX = /^#[0-9a-f]{6}$/i;

export function isHexColor(value: unknown): value is string {
  return typeof value === "string" && HEX.test(value);
}

/** Stored colours, with anything missing or broken put back to its default. */
export function parseGraphColors(raw: string | null | undefined): GraphColors {
  let stored: Record<string, unknown> = {};
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) stored = parsed as Record<string, unknown>;
  } catch {
    // A broken value is the same as none.
  }
  const template =
    stored.template === "custom" || (typeof stored.template === "string" && stored.template in COLOR_TEMPLATES)
      ? (stored.template as ColorTemplate)
      : DEFAULT_GRAPH_COLORS.template;
  const list = Array.isArray(stored.custom) ? stored.custom : [];
  const custom = DEFAULT_GRAPH_COLORS.custom.map((fallback, i) => (isHexColor(list[i]) ? list[i].toLowerCase() : fallback));
  return { template, custom };
}

/** The ten colours in use. */
export function paletteOf(colors: GraphColors): readonly string[] {
  return colors.template === "custom" ? colors.custom : COLOR_TEMPLATES[colors.template];
}

/** A group's colour by its place; "" for no group (the canvas draws those grey). */
export function colorAt(palette: readonly string[], index: number): string {
  return index < 0 || palette.length === 0 ? "" : palette[index % palette.length];
}

/** The colours with one place changed: the set in use becomes the viewer's own, with that one colour new. */
export function withSlotColor(colors: GraphColors, slot: number, color: string): GraphColors {
  if (!isHexColor(color) || slot < 0 || slot >= COLOR_SLOTS) return colors;
  const custom = [...paletteOf(colors)];
  custom[slot] = color.toLowerCase();
  return { template: "custom", custom };
}
