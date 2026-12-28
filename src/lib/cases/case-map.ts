import type { DocumentGraph, GraphNodeAttributes, LinkKind } from "../documents/graph";
import { weekStart } from "../documents/graph-groups";

// The case map (ilovelawyer-api's GET /api/client/cases/:id/map): every document, photo, missing item and
// date on the case, each with a status, and the document graph's links. Merged into the graph the canvas
// already draws, so a document keeps its key (its id), its card and its panel; a missing item or a date
// is a node of its own, keyed by its map id ("missing:…", "date:…").

export type CaseMapKind = "doc" | "photo" | "date" | "missing";
export type CaseMapStatus = "need" | "new" | "seen" | "missing" | "none";
export type CaseMapSource = "upload" | "email" | "intake" | "lawyer";

export interface CaseMapItem {
  id: string;
  kind: CaseMapKind;
  title: string;
  date: string | null;
  addedAt: string | null;
  status: CaseMapStatus;
  source: CaseMapSource;
  people: string[];
  parts: number;
  quote: string | null;
  documentId: string | null;
}

export interface CaseMapLink {
  id: string;
  source: string;
  target: string;
  kind: string;
  weight: number;
}

export interface CaseMap {
  items: CaseMapItem[];
  links: CaseMapLink[];
  graph: "ready" | "building" | "disabled" | "error";
  previousVisitAt: string | null;
}

/** What the map says about one node, kept on its attributes. */
export interface MapItemInfo {
  kind: CaseMapKind;
  status: CaseMapStatus;
  source: CaseMapSource;
  quote: string | null;
  people: string[];
  /** The map's own id ("doc:…", "missing:…", "date:…"). */
  mapId: string;
}

export interface MapFilters {
  /** Only what needs the client: a date coming up, or something missing. */
  needsYou: boolean;
  /** Only what's dated this week. */
  today: boolean;
}

export const NO_MAP_FILTERS: MapFilters = { needsYou: false, today: false };

/** The node an item is on the canvas: a document by its id, anything else by its map id. */
export const nodeKeyOf = (item: Pick<CaseMapItem, "id" | "documentId">): string => item.documentId ?? item.id;

const isDocument = (kind: CaseMapKind) => kind === "doc" || kind === "photo";

function infoOf(item: CaseMapItem): MapItemInfo {
  return { kind: item.kind, status: item.status, source: item.source, quote: item.quote, people: item.people, mapId: item.id };
}

function attributesFrom(item: CaseMapItem): GraphNodeAttributes {
  return {
    name: item.title,
    mimeType: item.kind === "photo" ? "image/*" : null,
    pageCount: item.parts,
    uploadedAt: item.date ?? "",
    degree: 0,
    community: null,
    pageRank: 0,
    entities: [],
    item: infoOf(item),
  };
}

/**
 * The graph with every map item on it. A document the graph already has keeps its graph details (topic,
 * page rank, names) and gains the map's status; anything else comes from the map alone. With no graph
 * (graphify failing) the map's own links are drawn. Links only join nodes that are on the map.
 *
 * `onCase` is the case's documents as the case itself lists them now. The graph refreshes every few seconds
 * while it builds and the map doesn't, so a document the graph has, the map hasn't listed yet and the case
 * still holds is kept, without map details, until the map catches up.
 */
export function withMapItems(graph: DocumentGraph | null, map: CaseMap, onCase?: ReadonlySet<string>): DocumentGraph {
  const known = new Map((graph?.nodes ?? []).map((n) => [n.key, n.attributes]));
  const nodes = map.items.map((item) => {
    const key = nodeKeyOf(item);
    const fromGraph = isDocument(item.kind) ? known.get(key) : undefined;
    return { key, attributes: fromGraph ? { ...fromGraph, item: infoOf(item) } : attributesFrom(item) };
  });
  const listed = new Set(nodes.map((n) => n.key));
  for (const n of graph?.nodes ?? []) if (onCase?.has(n.key) && !listed.has(n.key)) nodes.push({ key: n.key, attributes: n.attributes });
  const onMap = new Set(nodes.map((n) => n.key));
  const edges: DocumentGraph["edges"] = graph
    ? graph.edges.filter((e) => onMap.has(e.source) && onMap.has(e.target))
    : map.links
        .map((l) => ({
          key: l.id,
          source: l.source.replace(/^doc:/, ""),
          target: l.target.replace(/^doc:/, ""),
          attributes: { kind: l.kind as LinkKind, weight: l.weight, confidence: l.weight, provenance: "map", reason: "", evidence: null },
        }))
        .filter((e) => onMap.has(e.source) && onMap.has(e.target));
  const attributes: DocumentGraph["attributes"] = graph
    ? { ...graph.attributes, documentCount: nodes.length, linkCount: edges.length }
    : { caseId: "", documentCount: nodes.length, linkCount: edges.length, communities: [], build: null };
  return { options: graph?.options ?? { type: "undirected", multi: true, allowSelfLoops: false }, attributes, nodes, edges };
}

/** Which documents the case holds, in any order: when it changes (an upload, a removal) the map is read again. */
export function documentsSignature(documents: readonly { id: string }[]): string {
  return documents.map((d) => d.id).sort().join(",");
}

/** Which nodes breathe (new since the last visit), which wear the pulse ring (need the client), and each one's status. */
export function mapMarks(graph: DocumentGraph): { fresh: ReadonlySet<string>; ring: ReadonlySet<string>; statusOf: ReadonlyMap<string, CaseMapStatus> } {
  const statusOf = new Map<string, CaseMapStatus>();
  for (const n of graph.nodes) if (n.attributes.item) statusOf.set(n.key, n.attributes.item.status);
  const keysWith = (status: CaseMapStatus) => new Set([...statusOf].filter(([, s]) => s === status).map(([k]) => k));
  return { fresh: keysWith("new"), ring: keysWith("need"), statusOf };
}

/** The nodes the filters dim (by node key). Needs you keeps need and missing; Today keeps what's dated this week. */
export function applyMapFilters(items: readonly CaseMapItem[], filters: MapFilters, now: Date, timeZone: string): ReadonlySet<string> {
  const dimmed = new Set<string>();
  if (!filters.needsYou && !filters.today) return dimmed;
  const monday = weekStart(now, timeZone);
  const sunday = new Date(Date.parse(`${monday}T00:00:00Z`) + 6 * 86_400_000).toISOString().slice(0, 10);
  const dayOf = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
  for (const item of items) {
    const needs = item.status === "need" || item.status === "missing";
    const day = item.date && !Number.isNaN(Date.parse(item.date)) ? dayOf(item.date) : null;
    const thisWeek = !!day && day >= monday && day <= sunday;
    if ((filters.needsYou && !needs) || (filters.today && !thisWeek)) dimmed.add(nodeKeyOf(item));
  }
  return dimmed;
}

export type MapMarks = ReturnType<typeof mapMarks>;

/**
 * The marks with this visit's new items kept new. The visit is stored once the map is drawn, so a later read
 * (after an upload, say) calls them seen or none; they stay new until the page is left. Need and missing
 * outrank new, as on the API.
 */
export function keepFresh(sticky: ReadonlySet<string>, marks: MapMarks): MapMarks {
  const statusOf = new Map(marks.statusOf);
  const fresh = new Set(marks.fresh);
  for (const key of sticky) {
    const status = statusOf.get(key);
    if (status !== "seen" && status !== "none" && status !== "new") continue;
    statusOf.set(key, "new");
    fresh.add(key);
  }
  return { fresh, ring: marks.ring, statusOf };
}

/** The design's status colours. New is the theme's ink (#252525 in light mode), so it turns light in dark mode. */
export const NEED_COLOR = "#c48a00";
export const SEEN_COLOR = "#b5b4ad";
/** Put in the client's reply pack (kept in their browser): the design's green. */
export const PACK_COLOR = "#3f8f5a";

/** A dot's colour by its status: need, new and seen have their own; nothing to do and missing are `neutral`
 * (missing is also drawn as a dashed outline); a dot with no status (no case map) keeps its group's. */
export function statusColor(status: CaseMapStatus | undefined, ink: string, group: string, neutral: string = group): string {
  if (status === "need") return NEED_COLOR;
  if (status === "new") return ink;
  if (status === "seen") return SEEN_COLOR;
  // On the case map every dot shows its status, as the design has it: the group's colour stays on its pill.
  if (status === "none" || status === "missing") return neutral;
  return group;
}
