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

/**
 * Places each group's name label beside its block, never on a dot and never on another label. The
 * groups sit around a ring, so a label goes on the side of its block facing away from the ring's middle
 * (`centre`): out past the ring, where nothing else draws. `above` puts the label over the block first
 * instead, as when the view is zoomed in on the cards. A label that can't go anywhere clear, or would
 * leave the part of the stage the bars leave clear (`area`), is left out rather than squeezed in; the
 * candidates come biggest group first, so the big groups keep their names.
 */
export function placeGroupLabels(input: {
  candidates: readonly LabelCandidate[];
  centre: { x: number; y: number };
  area: Rect;
  gap: number;
  above?: boolean;
}): { key: string; left: number; top: number }[] {
  const { candidates, centre, area, gap } = input;
  const overlaps = (a: Rect, b: Rect) => a.left < b.right + gap && b.left < a.right + gap && a.top < b.bottom + gap && b.top < a.bottom + gap;
  const dots = candidates.map((c) => c.box);
  const placed: Rect[] = [];
  const out: { key: string; left: number; top: number }[] = [];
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
      if (dots.some((d) => overlaps(rect, d)) || placed.some((p) => overlaps(rect, p))) continue;
      placed.push(rect);
      out.push({ key, left: Math.round(rect.left), top: Math.round(rect.top) });
      break;
    }
  }
  return out;
}
