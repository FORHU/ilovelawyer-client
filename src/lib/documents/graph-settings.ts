// The graph's look and physics, Obsidian-style: kept per browser, not per case, like Obsidian's own
// graph settings. Every value is a slider position; the canvas turns them into sizes and forces.

export interface GraphDisplaySettings {
  /** Multiplies every dot's size. */
  nodeSize: number;
  /** Multiplies every link's width. */
  linkThickness: number;
  /** How far you can zoom out before names fade: higher shows names sooner. */
  textFade: number;
  /** Pull toward the middle (ForceAtlas2 gravity). */
  centerForce: number;
  /** Push between dots (ForceAtlas2 scaling ratio). */
  repelForce: number;
  /** Pull along links (ForceAtlas2 edge-weight influence). */
  linkForce: number;
}

export interface SettingRange {
  min: number;
  max: number;
  step: number;
}

export const GRAPH_SETTING_RANGES: Record<keyof GraphDisplaySettings, SettingRange> = {
  nodeSize: { min: 0.4, max: 2.5, step: 0.1 },
  linkThickness: { min: 0.2, max: 3, step: 0.1 },
  textFade: { min: 0, max: 1, step: 0.05 },
  centerForce: { min: 0, max: 1, step: 0.05 },
  repelForce: { min: 0, max: 1, step: 0.05 },
  linkForce: { min: 0, max: 1, step: 0.05 },
};

export const DEFAULT_GRAPH_SETTINGS: GraphDisplaySettings = {
  nodeSize: 1,
  linkThickness: 1,
  textFade: 0.5,
  centerForce: 0.3,
  repelForce: 0.5,
  linkForce: 0.5,
};

export const GRAPH_SETTINGS_STORAGE_KEY = "ilovelawyer.graph-settings.v1";

function clamp(value: number, { min, max }: SettingRange): number {
  return Math.min(max, Math.max(min, value));
}

/** Stored settings, with anything missing, mistyped or out of range put back to its default. */
export function parseGraphSettings(raw: string | null | undefined): GraphDisplaySettings {
  let stored: Record<string, unknown> = {};
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) stored = parsed as Record<string, unknown>;
  } catch {
    // A broken value is the same as none.
  }
  const settings = { ...DEFAULT_GRAPH_SETTINGS };
  for (const key of Object.keys(DEFAULT_GRAPH_SETTINGS) as (keyof GraphDisplaySettings)[]) {
    const value = stored[key];
    if (typeof value === "number" && Number.isFinite(value)) settings[key] = clamp(value, GRAPH_SETTING_RANGES[key]);
  }
  return settings;
}

/** The ForceAtlas2 settings the three force sliders stand for. */
export function layoutForces(settings: Pick<GraphDisplaySettings, "centerForce" | "repelForce" | "linkForce">) {
  return {
    gravity: 0.05 + settings.centerForce * 3,
    scalingRatio: 1 + settings.repelForce * 39,
    edgeWeightInfluence: settings.linkForce * 2,
  };
}

/** Rendered dot size (px) under which a name isn't drawn: the text-fade slider, inverted. */
export function labelThreshold(textFade: number): number {
  return 1 + (1 - clamp(textFade, GRAPH_SETTING_RANGES.textFade)) * 6;
}

/** How opaque a name is drawn, fading in over a few pixels above the threshold instead of popping in. */
export function labelOpacity(renderedSize: number, threshold: number): number {
  return Math.max(0, Math.min(1, (renderedSize - threshold) / 4 + 0.25));
}

/** #rrggbb plus an alpha in 0..1, as the 8-digit hex sigma reads. Other colour strings pass unchanged. */
export function withAlpha(color: string, alpha: number): string {
  if (!/^#[0-9a-f]{6}$/i.test(color)) return color;
  const a = Math.round(Math.max(0, Math.min(1, alpha)) * 255);
  return `${color}${a.toString(16).padStart(2, "0")}`;
}
