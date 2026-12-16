import type { GroupBox, Point } from "./graph-groups";

// Zoomed in and grouped, each group's documents show as cards in a few columns under the group's
// name: the most important in the middle column, the rest filling outwards, the side columns set
// half a card lower so the cluster reads as one shape. All in graph units, y growing upwards.

const MAX_COLUMNS = 5;
/** Rounds of pushing clusters apart before giving up (they rarely need more than a few). */
const PUSH_ROUNDS = 50;

/** How many columns a group of n cards gets: the smallest odd number at or above √n, at most 5. */
export function clusterColumns(n: number): number {
  const root = Math.max(1, Math.ceil(Math.sqrt(n)));
  return Math.min(MAX_COLUMNS, root % 2 ? root : root + 1);
}

interface Box {
  left: number;
  right: number;
  bottom: number;
  top: number;
}

/** Each card's offset from its cluster's middle, in the order given (the first is the hero). */
function layoutCluster(n: number, card: { width: number; height: number }, gap: number): Point[] {
  const columns = clusterColumns(n);
  const mid = (columns - 1) / 2;
  // Ties go middle-out, then left first.
  const preference = [mid, ...Array.from({ length: mid }, (_, i) => [mid - i - 1, mid + i + 1]).flat()];
  const counts = new Array<number>(columns).fill(0);
  const offsets: Point[] = [];
  for (let i = 0; i < n; i++) {
    const column = i === 0 ? mid : preference.reduce((best, c) => (counts[c] < counts[best] ? c : best));
    const row = counts[column]++;
    const lowered = Math.abs(column - mid) % 2 === 1 ? card.height / 2 : 0;
    offsets.push({ x: (column - mid) * (card.width + gap), y: -row * (card.height + gap) - lowered });
  }
  // Centre the cluster's own box on (0, 0).
  const box = boxOf(offsets, card);
  const cx = (box.left + box.right) / 2;
  const cy = (box.bottom + box.top) / 2;
  return offsets.map((p) => ({ x: p.x - cx, y: p.y - cy }));
}

function boxOf(points: Point[], card: { width: number; height: number }): Box {
  return {
    left: Math.min(...points.map((p) => p.x)) - card.width / 2,
    right: Math.max(...points.map((p) => p.x)) + card.width / 2,
    bottom: Math.min(...points.map((p) => p.y)) - card.height / 2,
    top: Math.max(...points.map((p) => p.y)) + card.height / 2,
  };
}

/**
 * Where each card goes: every group as a cluster centred on its `centre`, then clusters that would
 * come closer than `gaps.group` pushed apart. Empty groups are skipped.
 */
export function clusterCards(
  groups: readonly { key: string; ids: readonly string[]; centre: Point }[],
  card: { width: number; height: number },
  gaps: { card: number; group: number } = { card: 0, group: 0 },
): Map<string, Point> {
  const clusters = groups
    .filter((g) => g.ids.length > 0)
    .map((g) => {
      const offsets = layoutCluster(g.ids.length, card, gaps.card);
      const box = boxOf(offsets, card);
      return { ids: g.ids, offsets, x: g.centre.x, y: g.centre.y, halfW: (box.right - box.left) / 2, halfH: (box.top - box.bottom) / 2 };
    });

  for (let round = 0; round < PUSH_ROUNDS; round++) {
    let moved = false;
    for (let i = 0; i < clusters.length; i++) {
      for (let j = i + 1; j < clusters.length; j++) {
        const a = clusters[i];
        const b = clusters[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        // How much more room each axis needs for the two boxes to sit a group gap apart.
        const needX = a.halfW + b.halfW + gaps.group - Math.abs(dx);
        const needY = a.halfH + b.halfH + gaps.group - Math.abs(dy);
        if (needX <= 1e-9 || needY <= 1e-9) continue;
        moved = true;
        // Push along the axis that needs less; on a dead tie (same centre), sideways, the later one right.
        if (needX <= needY) {
          const sign = dx > 0 || (dx === 0 && j > i) ? 1 : -1;
          a.x -= (sign * needX) / 2;
          b.x += (sign * needX) / 2;
        } else {
          const sign = dy > 0 ? 1 : -1;
          a.y -= (sign * needY) / 2;
          b.y += (sign * needY) / 2;
        }
      }
    }
    if (!moved) break;
  }

  const positions = new Map<string, Point>();
  for (const c of clusters) c.ids.forEach((id, n) => positions.set(id, { x: c.x + c.offsets[n].x, y: c.y + c.offsets[n].y }));
  return positions;
}

/** Each group's cards framed as one box (centre and size, graph units), for the group's name over them. */
export function clusterBoxes(
  groups: readonly { key: string; ids: readonly string[] }[],
  positions: ReadonlyMap<string, Point>,
  card: { width: number; height: number },
): GroupBox[] {
  return groups.flatMap((g) => {
    const points = g.ids.map((id) => positions.get(id)).filter((p): p is Point => !!p);
    if (!points.length) return [];
    const box = boxOf(points, card);
    return [{ key: g.key, x: (box.left + box.right) / 2, y: (box.bottom + box.top) / 2, width: box.right - box.left, height: box.top - box.bottom }];
  });
}

/** Where a document's card is drawn: where the viewer dragged it, else its place in its cluster. */
export function cardPosition(
  id: string,
  layout: { positions: ReadonlyMap<string, Point> },
  dragged: ReadonlyMap<string, Point>,
): Point | undefined {
  return dragged.get(id) ?? layout.positions.get(id);
}

/** The frame to zoom to for a group: its card cluster while cards show (cardBoxes given), else its dots. */
export function groupFrame(key: string, dotBoxes: readonly GroupBox[], cardBoxes: readonly GroupBox[] | null): GroupBox | undefined {
  return (cardBoxes ?? dotBoxes).find((b) => b.key === key);
}
