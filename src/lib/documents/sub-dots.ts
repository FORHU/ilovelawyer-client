import type { Point } from "./graph-groups";

/** Small dots around a document's dot, one for each page past the first (at most 12), so a long
 * document looks heavier than a one-pager. Offsets in pixels from the dot's centre, on a ring just
 * outside `radius`, evenly spread from the top and a little staggered so they read as a scatter. */
export function subDotOffsets(count: number, radius: number, max = 12): Point[] {
  const n = Math.min(max, Math.max(0, Math.floor(count) - 1));
  return Array.from({ length: n }, (_, i) => {
    const angle = -Math.PI / 2 + (i / n) * 2 * Math.PI;
    const ring = radius * (i % 2 ? 1.55 : 1.3);
    return { x: Math.cos(angle) * ring, y: Math.sin(angle) * ring };
  });
}
