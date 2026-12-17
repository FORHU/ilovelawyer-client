import { mergeEdges, type DocumentGraph, type EntityType, type LinkKind } from "./graph";

// What the canvas draws, worked out from the API's graph and the viewer's choices: which kinds of link to
// show, whether to hide documents with no link, and which kinds of name to add as dots of their own.

export const ENTITY_KEY_PREFIX = "entity:";

export interface GraphViewOptions {
  /** Kinds of link to draw; a kind not listed is hidden. */
  kinds: ReadonlySet<LinkKind>;
  /** Leave out documents with no link left to draw. */
  hideOrphans: boolean;
  /** Kinds of name drawn as dots, joined to the documents that mention them. */
  entityTypes: ReadonlySet<EntityType>;
}

export interface CanvasNode {
  key: string;
  label: string;
  size: number;
  /** The document's group, by its place in the legend; -1 for none (and for every name dot). */
  group: number;
  kind: "document" | "entity";
  /** A document's pages (0 when unknown, and for a name dot): each past the first gets a small dot. */
  pages?: number;
}

export interface CanvasEdge {
  key: string;
  source: string;
  target: string;
  weight: number;
}

export interface CanvasGraph {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
}

/** A name dot links documents only when at least this many mention it: one document's names are its card's business. */
export const MIN_ENTITY_DOCUMENTS = 2;

/** Bigger for documents that matter more to the case (PageRank) and that link to more others. */
export function nodeSize(pageRank: number, degree: number): number {
  return 5 + 9 * Math.max(0, Math.min(1, pageRank)) + Math.min(degree, 10) * 0.35;
}

export function entityKey(entityId: string): string {
  return `${ENTITY_KEY_PREFIX}${entityId}`;
}

export function isEntityKey(key: string): boolean {
  return key.startsWith(ENTITY_KEY_PREFIX);
}

/** The kinds of link the graph has, in a fixed order, for the filter. */
export const LINK_KINDS: LinkKind[] = ["DUPLICATE", "VERSION_OF", "SIMILAR_CONTENT", "SAME_THREAD", "SHARES_ENTITY", "REFERENCES", "SAME_EVENT"];
export const ENTITY_TYPES: EntityType[] = ["PERSON", "ORGANIZATION", "AMOUNT", "DATE", "EVENT", "ADDRESS", "ACCOUNT_OR_ID", "DOCUMENT_REF", "LAW_OR_CLAUSE"];

export function kindsIn(graph: DocumentGraph): LinkKind[] {
  const present = new Set(graph.edges.map((e) => e.attributes.kind));
  return LINK_KINDS.filter((k) => present.has(k));
}

export function entityTypesIn(graph: DocumentGraph): EntityType[] {
  const present = new Set(graph.nodes.flatMap((n) => n.attributes.entities.map((e) => e.type)));
  return ENTITY_TYPES.filter((t) => present.has(t));
}

export function defaultViewOptions(graph?: DocumentGraph): GraphViewOptions {
  return { kinds: new Set(graph ? kindsIn(graph) : LINK_KINDS), hideOrphans: false, entityTypes: new Set() };
}

/** One name and the documents (in this graph) that mention it. */
export interface EntityInGraph {
  id: string;
  type: EntityType;
  name: string;
  documentIds: string[];
}

export function entitiesOf(graph: DocumentGraph): Map<string, EntityInGraph> {
  const byId = new Map<string, EntityInGraph>();
  for (const node of graph.nodes) {
    for (const e of node.attributes.entities) {
      const entry = byId.get(e.id) ?? { id: e.id, type: e.type, name: e.name, documentIds: [] };
      if (!entry.documentIds.includes(node.key)) entry.documentIds.push(node.key);
      byId.set(e.id, entry);
    }
  }
  return byId;
}

export function toCanvasGraph(graph: DocumentGraph, options: GraphViewOptions): CanvasGraph {
  const groupIndex = new Map(graph.attributes.communities.map((c, i) => [c.id, i]));
  const shownEdges = graph.edges.filter((e) => options.kinds.has(e.attributes.kind));
  const edges: CanvasEdge[] = mergeEdges(shownEdges).map((e) => ({
    key: `${e.source}|${e.target}`,
    source: e.source,
    target: e.target,
    weight: Math.max(0.05, e.weight),
  }));

  const entityNodes: CanvasNode[] = [];
  if (options.entityTypes.size) {
    for (const entity of entitiesOf(graph).values()) {
      if (!options.entityTypes.has(entity.type) || entity.documentIds.length < MIN_ENTITY_DOCUMENTS) continue;
      const key = entityKey(entity.id);
      entityNodes.push({ key, label: entity.name, size: 3 + Math.min(entity.documentIds.length, 8) * 0.5, group: -1, kind: "entity" });
      for (const documentId of entity.documentIds) edges.push({ key: `${key}|${documentId}`, source: key, target: documentId, weight: 0.3 });
    }
  }

  const linked = new Set(edges.flatMap((e) => [e.source, e.target]));
  const documentNodes: CanvasNode[] = graph.nodes
    // A local graph's centre always stays, even when every one of its links is filtered out.
    .filter((n) => !options.hideOrphans || linked.has(n.key) || n.key === graph.attributes.centerId)
    .map((n) => ({
      key: n.key,
      label: n.attributes.name,
      size: nodeSize(n.attributes.pageRank, n.attributes.degree),
      group: n.attributes.community != null ? (groupIndex.get(n.attributes.community) ?? -1) : -1,
      kind: "document" as const,
      pages: n.attributes.pageCount ?? 0,
    }));
  return { nodes: [...documentNodes, ...entityNodes], edges };
}

/** Dots where every word of the query (case and accents ignored) is in the dot's name or in the names
 * `alsoNamed` gives it (the people and organisations a document names, shown as dots or not); null for
 * an empty query. */
export function searchMatches(
  nodes: CanvasNode[],
  query: string,
  alsoNamed?: ReadonlyMap<string, readonly string[]>,
): Set<string> | null {
  const fold = (s: string) => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return null;
  return new Set(
    nodes
      .filter((n) => {
        const text = fold([n.label, ...(alsoNamed?.get(n.key) ?? [])].join(" "));
        return words.every((w) => text.includes(w));
      })
      .map((n) => n.key),
  );
}

/** The people and organisations each document names, for the search. */
export function namesByDocument(graph: DocumentGraph): Map<string, string[]> {
  return new Map(
    graph.nodes.map((n) => [
      n.key,
      [...new Set((n.attributes.entities ?? []).filter((e) => e.type === "PERSON" || e.type === "ORGANIZATION").map((e) => e.name))],
    ]),
  );
}

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface Rect {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

/** How far the controls laid over the graph (the bar, the greeting, the chat bar) reach in from the
 * top and the bottom of the stage, in pixels, so a fit can keep the case clear of them. Hidden controls
 * (an empty rect) and anything that would take more than half the stage are left out. */
export function chromeInsets(stage: Rect, chrome: { rect: Rect; edge: "top" | "bottom" }[]): Insets {
  const height = stage.bottom - stage.top;
  const insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  for (const { rect, edge } of chrome) {
    if (rect.bottom - rect.top <= 0 || rect.right - rect.left <= 0) continue;
    const reach = edge === "top" ? rect.bottom - stage.top : stage.bottom - rect.top;
    if (reach <= 0 || reach > height / 2) continue;
    insets[edge] = Math.max(insets[edge], reach);
  }
  return insets;
}

/** Where the clicked document's card sits by its dot: above it, under it, or beside it. */
export type FocusSide = "above" | "below" | "right" | "left";

/**
 * Places the clicked document's card by its dot, clear of the bar at the top (`top`) and of the chat bar and
 * the briefing at the bottom (`bottom`). Above the dot where it fits, else under it; where neither fits (a
 * short stage, the dot mid-way down), beside the dot, so the card isn't hidden under the chrome.
 */
export function placeFocusCard(input: {
  x: number;
  y: number;
  radius: number;
  width: number;
  height: number;
  gap: number;
  top: number;
  bottom: number;
  stageWidth: number;
  stageHeight: number;
}): { side: FocusSide; left: number; top: number } {
  const { x, y, radius, width, height, gap, stageWidth, stageHeight } = input;
  const floor = stageHeight - input.bottom;
  const aboveTop = y - radius - gap - height;
  if (aboveTop >= input.top) return { side: "above", left: x - width / 2, top: aboveTop };
  const belowTop = y + radius + gap;
  if (belowTop + height <= floor) return { side: "below", left: x - width / 2, top: belowTop };
  // Beside the dot, on the side facing the stage's middle (away from the side panel) unless that runs off the
  // stage; level with the dot, kept between the bars.
  const fitsRight = x + radius + gap + width <= stageWidth;
  const fitsLeft = x - radius - gap - width >= 0;
  const right = x <= stageWidth / 2 ? fitsRight || !fitsLeft : !fitsLeft && fitsRight;
  const level = Math.max(input.top, Math.min(y - height / 2, floor - height));
  return right ? { side: "right", left: x + radius + gap, top: level } : { side: "left", left: x - radius - gap - width, top: level };
}

/** A group's name label to place: its on-screen block (where its dots draw) and the label's size. */
export interface LabelCandidate {
  key: string;
  box: Rect;
  width: number;
  height: number;
}

/** A placed name label: its top-left corner, and, when it sits away from its group, a line from the
 * label (`x1`, `y1`) to the edge of the group's block (`x2`, `y2`). */
export interface PlacedLabel {
  key: string;
  left: number;
  top: number;
  line?: { x1: number; y1: number; x2: number; y2: number };
}

/**
 * Places each group's name label. Where every label fits right beside its block (on the side facing away
 * from the ring's middle, `centre`, or over it with `above`, as when zoomed in on the cards) without
 * touching a dot or another label, that's where they go. Otherwise, as when the view is zoomed far out and
 * the ring is small, every label goes in a column either side of the ring, level with its group as far as
 * the stack allows, with a thin line back to its group, so each group keeps its name. Labels stay inside
 * the part of the stage the bars leave clear (`area`); where a column can't hold them all, the smallest
 * groups (last, as the candidates come biggest first) are left out.
 */
export function placeGroupLabels(input: {
  candidates: readonly LabelCandidate[];
  centre: { x: number; y: number };
  area: Rect;
  gap: number;
  above?: boolean;
}): PlacedLabel[] {
  const beside = labelsBeside(input);
  if (input.above || beside.length === input.candidates.length) return beside;
  const columns = labelsInColumns(input);
  return columns.length >= beside.length ? columns : beside;
}

function overlapsWithGap(a: Rect, b: Rect, gap: number): boolean {
  return a.left < b.right + gap && b.left < a.right + gap && a.top < b.bottom + gap && b.top < a.bottom + gap;
}

function labelsBeside(input: { candidates: readonly LabelCandidate[]; centre: { x: number; y: number }; area: Rect; gap: number; above?: boolean }): PlacedLabel[] {
  const { candidates, centre, area, gap } = input;
  const dots = candidates.map((c) => c.box);
  const placed: Rect[] = [];
  const out: PlacedLabel[] = [];
  for (const { key, box, width, height } of candidates) {
    const midX = (box.left + box.right) / 2;
    const midY = (box.top + box.bottom) / 2;
    const at = {
      above: { left: midX - width / 2, top: box.top - gap - height },
      below: { left: midX - width / 2, top: box.bottom + gap },
      right: { left: box.right + gap, top: midY - height / 2 },
      left: { left: box.left - gap - width, top: midY - height / 2 },
    } satisfies Record<FocusSide, { left: number; top: number }>;
    const dx = midX - centre.x;
    const dy = midY - centre.y;
    const vertical: FocusSide = dy > 0 ? "below" : "above";
    const sideways: FocusSide = dx > 0 ? "right" : "left";
    const order: FocusSide[] = input.above
      ? ["above", "below", "right", "left"]
      : Math.abs(dy) >= Math.abs(dx) * 0.6
        ? [vertical, sideways, vertical === "above" ? "below" : "above", sideways === "right" ? "left" : "right"]
        : [sideways, vertical, vertical === "above" ? "below" : "above", sideways === "right" ? "left" : "right"];
    for (const side of order) {
      const spot = at[side];
      const rect = { left: spot.left, top: spot.top, right: spot.left + width, bottom: spot.top + height };
      if (rect.left < area.left || rect.right > area.right || rect.top < area.top || rect.bottom > area.bottom) continue;
      if (dots.some((d) => overlapsWithGap(rect, d, gap)) || placed.some((p) => overlapsWithGap(rect, p, gap))) continue;
      placed.push(rect);
      out.push({ key, left: Math.round(rect.left), top: Math.round(rect.top) });
      break;
    }
  }
  return out;
}

/** Stacks labels in a column: each as near its wanted top as it can be, none overlapping, all between
 * `min` and `max`. Returns null when they don't fit. */
function stack(wanted: readonly { top: number; height: number }[], gap: number, min: number, max: number): number[] | null {
  const tops: number[] = [];
  for (const [i, w] of wanted.entries()) tops.push(Math.max(w.top, min, i ? tops[i - 1] + wanted[i - 1].height + gap : min));
  for (let i = wanted.length - 1; i >= 0; i--) {
    const limit = i === wanted.length - 1 ? max - wanted[i].height : tops[i + 1] - gap - wanted[i].height;
    tops[i] = Math.min(tops[i], limit);
  }
  return tops.every((t) => t >= min) ? tops : null;
}

function labelsInColumns(input: { candidates: readonly LabelCandidate[]; centre: { x: number; y: number }; area: Rect; gap: number }): PlacedLabel[] {
  const { centre, area, gap } = input;
  let kept = [...input.candidates];
  if (!kept.length) return [];
  const ringLeft = Math.min(...kept.map((c) => c.box.left));
  const ringRight = Math.max(...kept.map((c) => c.box.right));
  // Lines need a little run before the label, so the columns stand a little off the ring.
  const reach = gap * 3;
  while (kept.length) {
    // Each group goes on its own side of the ring; the ones straight above or below go to the emptier side.
    const sides: { right: LabelCandidate[]; left: LabelCandidate[] } = { right: [], left: [] };
    const middle: LabelCandidate[] = [];
    const span = Math.max(1, ringRight - ringLeft);
    for (const c of kept) {
      const dx = (c.box.left + c.box.right) / 2 - centre.x;
      if (Math.abs(dx) < span * 0.08) middle.push(c);
      else sides[dx > 0 ? "right" : "left"].push(c);
    }
    for (const c of middle) (sides.right.length <= sides.left.length ? sides.right : sides.left).push(c);
    const out: PlacedLabel[] = [];
    let fits = true;
    for (const side of ["left", "right"] as const) {
      const column = sides[side].sort((a, b) => a.box.top + a.box.bottom - (b.box.top + b.box.bottom));
      const tops = stack(
        column.map((c) => ({ top: (c.box.top + c.box.bottom) / 2 - c.height / 2, height: c.height })),
        gap / 2,
        area.top,
        area.bottom,
      );
      if (!tops) {
        fits = false;
        break;
      }
      for (const [i, c] of column.entries()) {
        const left = side === "right" ? Math.min(ringRight + reach, area.right - c.width) : Math.max(ringLeft - reach - c.width, area.left);
        const rect = { left, right: left + c.width, top: tops[i], bottom: tops[i] + c.height };
        // A column squeezed against the stage's edge would sit on the ring; that one doesn't fit.
        if (input.candidates.some((o) => overlapsWithGap(rect, o.box, 0))) {
          fits = false;
          break;
        }
        const y1 = rect.top + c.height / 2;
        const x1 = side === "right" ? rect.left : rect.right;
        // To the side of the block facing the label, level with the label where the block reaches.
        const x2 = side === "right" ? c.box.right : c.box.left;
        const y2 = Math.max(c.box.top, Math.min(c.box.bottom, y1));
        out.push({
          key: c.key,
          left: Math.round(rect.left),
          top: Math.round(rect.top),
          line: { x1: Math.round(x1), y1: Math.round(y1), x2: Math.round(x2), y2: Math.round(y2) },
        });
      }
      if (!fits) break;
    }
    if (fits) {
      // Back in the candidates' order (biggest group first), as the beside layout gives them.
      const order = new Map(input.candidates.map((c, i) => [c.key, i]));
      return out.sort((a, b) => order.get(a.key)! - order.get(b.key)!);
    }
    kept = kept.slice(0, -1);
  }
  return [];
}
