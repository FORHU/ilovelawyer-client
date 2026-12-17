// The group name pills' sizes, shared by the canvas (which draws and places them) and the case graph
// (which spaces the groups so every name fits).

/** A name pill's size in pixels: its height, and the room its padding, border, dot and gaps take. */
export const PILL = { height: 26, chrome: 2 + 20 + 8 + 12, gap: 8 } as const;
/** How far a dot draws past its centre at the smallest zoom, in pixels, so a pill keeps off it. */
export const DOT_REACH = 8;
export const PILL_MAX_WIDTH = 256;
/** Room kept between the case and the controls (or the canvas edge) when it's framed, in pixels. */
export const FIT_MARGIN = 24;

/** Text widths for the name pills, measured with the page's own font (12px, as the pills draw it). */
export function textMeasurer(): (text: string, weight: number) => number {
  const ctx = typeof document !== "undefined" ? document.createElement("canvas").getContext("2d") : null;
  const family = typeof document !== "undefined" ? getComputedStyle(document.body).fontFamily || "sans-serif" : "sans-serif";
  const cache = new Map<string, number>();
  return (text, weight) => {
    const key = `${weight}|${text}`;
    let width = cache.get(key);
    if (width == null) {
      if (ctx) {
        ctx.font = `${weight} 12px ${family}`;
        width = ctx.measureText(text).width;
      } else width = text.length * 7;
      cache.set(key, width);
    }
    return width;
  };
}

/** A name pill's width: its name in bold, its count, and its padding, border and dot. */
export function pillWidth(measure: (text: string, weight: number) => number, group: { label: string; count: number }): number {
  return Math.min(PILL_MAX_WIDTH, Math.ceil(measure(group.label, 600) + measure(String(group.count), 400) + PILL.chrome));
}
