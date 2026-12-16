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

/** Dots whose name contains every word of the query (case and accents ignored); null for an empty query. */
export function searchMatches(nodes: CanvasNode[], query: string): Set<string> | null {
  const fold = (s: string) => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return null;
  return new Set(nodes.filter((n) => words.every((w) => fold(n.label).includes(w))).map((n) => n.key));
}
