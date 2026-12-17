import type { DocumentGraph } from "./graph";
import { documentDay } from "./document-date";
import type { CaseMapSource, CaseMapStatus } from "@/lib/cases/case-map";

// "Group by" for the case graph: the documents sorted into groups (all together, or by topic, file type,
// month or the person they mention), each group a circle of documents, the circles set around one big ring. Neighbours sit
// one SPACING apart: a dot when zoomed out, its card when zoomed in, never overlapping.

/** "links" is the free, force-directed layout; the rest put documents in groups. */
export type GroupMode = "all" | "type" | "date" | "person" | "status" | "source" | "links" | "topic";
/** The menu's first choices, as the design lists them. Status and source need the case map (the case's whole graph). */
export const MAIN_GROUP_MODES: GroupMode[] = ["all", "type", "date", "person", "status", "source"];
/** Groupings that read the case map's item details: not offered on a local graph. */
export const MAP_GROUP_MODES: GroupMode[] = ["status", "source"];
/** Under "More" in the menu. */
export const MORE_GROUP_MODES: GroupMode[] = ["links", "topic"];
export const GROUP_MODES: GroupMode[] = [...MAIN_GROUP_MODES, ...MORE_GROUP_MODES];

export type FileKind = "pdf" | "word" | "sheet" | "image" | "email" | "audio" | "video" | "text" | "other";
const FILE_KINDS: FileKind[] = ["pdf", "word", "sheet", "image", "email", "audio", "video", "text", "other"];

export function fileKind(mimeType: string | null, name: string): FileKind {
  const mime = mimeType ?? "";
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (mime === "application/pdf" || ext === "pdf") return "pdf";
  if (mime.startsWith("image/") || ["jpg", "jpeg", "png", "gif", "webp", "heic"].includes(ext)) return "image";
  if (mime.startsWith("audio/") || ["mp3", "m4a", "wav"].includes(ext)) return "audio";
  if (mime.startsWith("video/") || ext === "mp4") return "video";
  if (mime === "message/rfc822" || ["eml", "msg"].includes(ext)) return "email";
  if (mime.includes("wordprocessingml") || mime === "application/msword" || ["doc", "docx"].includes(ext)) return "word";
  if (mime.includes("spreadsheetml") || mime === "application/vnd.ms-excel" || ["xls", "xlsx", "xlsm", "csv"].includes(ext)) return "sheet";
  if (mime.startsWith("text/") || ext === "txt") return "text";
  return "other";
}

/** What a group is, for its label; the words are the client's (case-graph.tsx). */
export type GroupName =
  | { kind: "all" }
  | { kind: "topic"; label: string | null; index: number }
  | { kind: "noTopic" }
  | { kind: "file"; file: FileKind }
  | { kind: "month"; start: string }
  | { kind: "thisWeek" }
  /** Dated after this week (a hearing, a deadline). */
  | { kind: "upcoming" }
  | { kind: "status"; status: CaseMapStatus }
  | { kind: "source"; source: CaseMapSource }
  /** The oldest months together: everything uploaded before `start` (a month's first day). */
  | { kind: "before"; start: string }
  | { kind: "person"; name: string }
  | { kind: "noPerson" }
  | { kind: "otherPeople" };

export interface DocumentGroup {
  key: string;
  name: GroupName;
  /** Its colour's place in the palette; -1 for the grey of "no group". */
  color: number;
  /** In the order they're laid out: the most important first, or the earliest by date. */
  documentIds: string[];
}

type Node = DocumentGraph["nodes"][number];

const byImportance = (a: Node, b: Node) => b.attributes.pageRank - a.attributes.pageRank || a.attributes.name.localeCompare(b.attributes.name);
const byUpload = (a: Node, b: Node) => a.attributes.uploadedAt.localeCompare(b.attributes.uploadedAt) || a.attributes.name.localeCompare(b.attributes.name);

/** No more date groups than this: the oldest months share one "Before" group. */
export const MAX_DATE_GROUPS = 12;
/** People with a group of their own; the rest share "Other people". */
export const MAX_PERSON_GROUPS = 8;

/** The viewer's own time zone, so "This week" and the months follow their calendar. */
export const localTimeZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** The calendar day `date` falls on in `timeZone`, as YYYY-MM-DD. */
function dayIn(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

/** The Monday of the week `now` falls in, in `timeZone`, as YYYY-MM-DD. */
export function weekStart(now: Date, timeZone: string = localTimeZone()): string {
  const today = new Date(`${dayIn(now, timeZone)}T00:00:00Z`);
  const day = (today.getUTCDay() + 6) % 7; // Monday 0 … Sunday 6
  return new Date(today.getTime() - day * 86_400_000).toISOString().slice(0, 10);
}

const monthOf = (day: string) => `${day.slice(0, 7)}-01`;

function byTopic(graph: DocumentGraph, nodes: Node[]): DocumentGroup[] {
  const groups: DocumentGroup[] = graph.attributes.communities.map((c, index) => ({
    key: `topic:${c.id}`,
    name: { kind: "topic", label: c.label, index },
    color: index,
    documentIds: nodes.filter((n) => n.attributes.community === c.id).sort(byImportance).map((n) => n.key),
  }));
  const known = new Set(graph.attributes.communities.map((c) => c.id));
  const none = nodes.filter((n) => !n.attributes.community || !known.has(n.attributes.community)).sort(byImportance);
  groups.push({ key: "topic:none", name: { kind: "noTopic" }, color: -1, documentIds: none.map((n) => n.key) });
  return groups;
}

function byType(nodes: Node[]): DocumentGroup[] {
  return FILE_KINDS.map((file, i) => ({
    key: `file:${file}`,
    name: { kind: "file" as const, file },
    color: file === "other" ? -1 : i,
    documentIds: nodes.filter((n) => fileKind(n.attributes.mimeType, n.attributes.name) === file).sort(byImportance).map((n) => n.key),
  }));
}

/** The day a document goes under By date: the day it's about (its timeline date, the latest date it mentions, a date in
 * its file name), else the day it was uploaded. */
function dayOfNode(n: Node, timeZone: string): string | null {
  const uploaded = n.attributes.uploadedAt;
  const uploadedDay = uploaded && !Number.isNaN(Date.parse(uploaded)) ? dayIn(new Date(uploaded), timeZone) : null;
  const own = documentDay({ name: n.attributes.name, uploadedDay, documentDate: n.attributes.documentDate, entities: n.attributes.entities });
  return own ?? uploadedDay;
}

/** By month, oldest first, then this week, then anything dated later (a hearing). A document goes under the day it's
 * about (a letter's date, a receipt's) when the case found one, else under the day it was uploaded. Past 12 groups the
 * oldest months share a "Before" group. A document with no date at all goes in the oldest group. */
function byDate(nodes: Node[], now: Date, timeZone: string): DocumentGroup[] {
  const monday = weekStart(now, timeZone);
  const known = new Map(nodes.map((n) => [n.key, dayOfNode(n, timeZone)]));
  const hasDate = (n: Node) => known.get(n.key) != null;
  const undated = nodes.filter((n) => !hasDate(n));
  const dated = nodes.filter(hasDate);
  const days = new Map(dated.map((n) => [n.key, known.get(n.key)!]));
  const dayOf = (n: Node) => days.get(n.key)!;
  const sunday = new Date(Date.parse(`${monday}T00:00:00Z`) + 6 * 86_400_000).toISOString().slice(0, 10);
  const upcoming = dated.filter((n) => dayOf(n) > sunday);
  const thisWeek = dated.filter((n) => dayOf(n) >= monday && dayOf(n) <= sunday);
  const earlier = dated.filter((n) => dayOf(n) < monday);
  const months = [...new Set(earlier.map((n) => monthOf(dayOf(n))))].sort();
  const room = MAX_DATE_GROUPS - (thisWeek.length ? 1 : 0) - (upcoming.length ? 1 : 0);
  const kept = months.length > room ? months.slice(months.length - (room - 1)) : months;
  const groups: { key: string; name: GroupName; members: Node[] }[] = [];
  if (kept.length < months.length) {
    groups.push({ key: "date:before", name: { kind: "before", start: kept[0] }, members: earlier.filter((n) => monthOf(dayOf(n)) < kept[0]) });
  }
  for (const start of kept) groups.push({ key: `date:${start}`, name: { kind: "month", start }, members: earlier.filter((n) => monthOf(dayOf(n)) === start) });
  if (thisWeek.length) groups.push({ key: "date:thisWeek", name: { kind: "thisWeek" }, members: thisWeek });
  if (upcoming.length) groups.push({ key: "date:upcoming", name: { kind: "upcoming" }, members: upcoming });
  if (undated.length) {
    if (groups.length) groups[0].members.push(...undated);
    else groups.push({ key: "date:none", name: { kind: "all" }, members: undated });
  }
  return groups.map((g, i) => ({ key: g.key, name: g.name, color: i, documentIds: g.members.sort(byUpload).map((n) => n.key) }));
}

/** Each document goes with the person it names who appears across the case the most, leaving out
 * someone named in nearly every document (most often the client): grouping by them says nothing.
 * Organisations stand in for a document that names no person. */
function byPerson(nodes: Node[]): DocumentGroup[] {
  const people = (n: Node, type: "PERSON" | "ORGANIZATION") => n.attributes.entities.filter((e) => e.type === type);
  const reach = new Map<string, { name: string; documents: number }>();
  for (const n of nodes) {
    for (const e of new Map(n.attributes.entities.filter((e) => e.type === "PERSON" || e.type === "ORGANIZATION").map((e) => [e.id, e])).values()) {
      const entry = reach.get(e.id) ?? { name: e.name, documents: 0 };
      entry.documents++;
      reach.set(e.id, entry);
    }
  }
  const everywhere = (id: string) => nodes.length >= 4 && (reach.get(id)?.documents ?? 0) >= nodes.length * 0.8;
  const pick = (n: Node): string | null => {
    for (const type of ["PERSON", "ORGANIZATION"] as const) {
      const named = people(n, type);
      const telling = named.filter((e) => !everywhere(e.id));
      const choices = telling.length ? telling : named;
      if (!choices.length) continue;
      return choices.reduce((best, e) => {
        const a = reach.get(e.id)!.documents;
        const b = reach.get(best.id)!.documents;
        return a > b || (a === b && e.name.localeCompare(best.name) < 0) ? e : best;
      }).id;
    }
    return null;
  };

  const members = new Map<string, Node[]>();
  const nobody: Node[] = [];
  for (const n of nodes) {
    const id = pick(n);
    if (!id) nobody.push(n);
    else members.set(id, [...(members.get(id) ?? []), n]);
  }
  const ranked = [...members.entries()].sort((a, b) => b[1].length - a[1].length || reach.get(a[0])!.name.localeCompare(reach.get(b[0])!.name));
  const own = ranked.slice(0, MAX_PERSON_GROUPS);
  const rest = ranked.slice(MAX_PERSON_GROUPS).flatMap(([, list]) => list);
  return [
    ...own.map(([id, list], i) => ({
      key: `person:${id}`,
      name: { kind: "person" as const, name: reach.get(id)!.name },
      color: i,
      documentIds: list.sort(byImportance).map((n) => n.key),
    })),
    { key: "person:others", name: { kind: "otherPeople" }, color: -1, documentIds: rest.sort(byImportance).map((n) => n.key) },
    { key: "person:none", name: { kind: "noPerson" }, color: -1, documentIds: nobody.sort(byImportance).map((n) => n.key) },
  ];
}

const STATUSES: CaseMapStatus[] = ["need", "new", "seen", "missing", "none"];
const SOURCES: CaseMapSource[] = ["upload", "email", "intake", "lawyer"];

/** By the case map's status: what needs the client first. A node with no map details has none. */
function byStatus(nodes: Node[]): DocumentGroup[] {
  return STATUSES.map((status, i) => ({
    key: `status:${status}`,
    name: { kind: "status" as const, status },
    color: status === "none" ? -1 : i,
    documentIds: nodes.filter((n) => (n.attributes.item?.status ?? "none") === status).sort(byImportance).map((n) => n.key),
  }));
}

/** By where an item came from; a node with no map details counts as an upload. */
function bySource(nodes: Node[]): DocumentGroup[] {
  return SOURCES.map((source, i) => ({
    key: `source:${source}`,
    name: { kind: "source" as const, source },
    color: i,
    documentIds: nodes.filter((n) => (n.attributes.item?.source ?? "upload") === source).sort(byImportance).map((n) => n.key),
  }));
}

/** The graph's documents in groups, empty groups left out. */
export function groupDocuments(
  graph: DocumentGraph,
  mode: Exclude<GroupMode, "links">,
  now: Date = new Date(),
  timeZone: string = localTimeZone(),
): DocumentGroup[] {
  const nodes = graph.nodes;
  const groups =
    mode === "all"
      ? [{ key: "all", name: { kind: "all" } as GroupName, color: 0, documentIds: [...nodes].sort(byImportance).map((n) => n.key) }]
      : mode === "topic"
        ? byTopic(graph, nodes)
        : mode === "type"
          ? byType(nodes)
          : mode === "date"
            ? byDate(nodes, now, timeZone)
            : mode === "status"
              ? byStatus(nodes)
              : mode === "source"
                ? bySource(nodes)
                : byPerson(nodes);
  return groups.filter((g) => g.documentIds.length > 0);
}

// ---- Layout ------------------------------------------------------------------------------------

/** The distance between two neighbouring documents in a group, in graph units. Zoomed in, a card
 * takes this much room across, so neighbours' cards never overlap. */
export const SPACING = 1;

export interface Point {
  x: number;
  y: number;
}

export interface GroupBox {
  key: string;
  /** Its centre and size (a circle's bounding square), in graph units; y grows upwards, as sigma draws it. */
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Arrangement {
  positions: Map<string, Point>;
  boxes: GroupBox[];
}

/** n points packed in a circle on a hexagonal grid, nearest the middle first, and the circle's radius. */
export function discPoints(n: number): { points: Point[]; radius: number } {
  if (n <= 0) return { points: [], radius: 0 };
  const rowHeight = SPACING * Math.sqrt(3) / 2;
  const reach = Math.ceil(Math.sqrt(n)) + 1;
  const candidates: (Point & { d: number; a: number })[] = [];
  for (let row = -reach; row <= reach; row++) {
    for (let col = -reach; col <= reach; col++) {
      const x = (col + (row & 1 ? 0.5 : 0)) * SPACING;
      const y = row * rowHeight;
      candidates.push({ x, y, d: Math.hypot(x, y), a: Math.atan2(y, x) });
    }
  }
  // Nearest first; on the same ring, clockwise from the top, so the circle fills evenly.
  candidates.sort((p, q) => p.d - q.d || ((p.a - Math.PI / 2 + 4 * Math.PI) % (2 * Math.PI)) - ((q.a - Math.PI / 2 + 4 * Math.PI) % (2 * Math.PI)));
  const points = candidates.slice(0, n).map(({ x, y }) => ({ x, y }));
  return { points, radius: Math.max(...points.map((p) => Math.hypot(p.x, p.y))) + SPACING / 2 };
}

/** Each group as a circle of documents, the first (most important) in the middle. The circles sit
 * around one big ring, like a clock face: the first group at the top, the rest clockwise in the
 * groups' order (earliest first by date). Each gets a share of the ring as wide as it needs, so a big
 * group never crowds its neighbours, and the ring is as small as fits them all. */
export function arrangeGroups(groups: readonly Pick<DocumentGroup, "key" | "documentIds">[]): Arrangement {
  const gap = SPACING * 2.5;
  const discs = groups.map((g) => ({ group: g, ...discPoints(g.documentIds.length) }));
  const positions = new Map<string, Point>();
  if (!discs.length) return { positions, boxes: [] };

  const centres = new Map<number, Point>();
  if (discs.length === 1) {
    centres.set(0, { x: 0, y: 0 });
  } else {
    // A circle grown by half the gap fits in the wedge of half-angle asin((r + gap / 2) / R) seen from
    // the ring's centre; wedges that don't overlap keep the circles a gap apart.
    const reach = discs.map((d) => d.radius + gap / 2);
    const widths = (ring: number) => reach.map((r) => 2 * Math.asin(Math.min(1, r / ring)));
    const total = (ring: number) => widths(ring).reduce((sum, w) => sum + w, 0);
    let low = Math.max(...reach), high = Math.max(low, reach.reduce((sum, r) => sum + r, 0));
    if (total(low) > 2 * Math.PI) {
      for (let i = 0; i < 60; i++) {
        const mid = (low + high) / 2;
        if (total(mid) > 2 * Math.PI) low = mid;
        else high = mid;
      }
      low = high;
    }
    const ring = low;
    const shares = widths(ring);
    const slack = (2 * Math.PI - shares.reduce((sum, w) => sum + w, 0)) / discs.length;
    // y grows upwards: the top is π/2, and clockwise is a falling angle.
    let angle = Math.PI / 2 + (shares[0] + slack) / 2;
    discs.forEach((_, i) => {
      const mid = angle - (shares[i] + slack) / 2;
      centres.set(i, { x: ring * Math.cos(mid), y: ring * Math.sin(mid) });
      angle -= shares[i] + slack;
    });
  }

  // The cluster's bounding box, centred on the origin.
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const [i, c] of centres) {
    minX = Math.min(minX, c.x - discs[i].radius);
    maxX = Math.max(maxX, c.x + discs[i].radius);
    minY = Math.min(minY, c.y - discs[i].radius);
    maxY = Math.max(maxY, c.y + discs[i].radius);
  }
  const dx = (minX + maxX) / 2, dy = (minY + maxY) / 2;
  const boxes: GroupBox[] = discs.map((disc, i) => {
    const c = centres.get(i)!;
    const cx = c.x - dx, cy = c.y - dy;
    disc.group.documentIds.forEach((id, n) => positions.set(id, { x: cx + disc.points[n].x, y: cy + disc.points[n].y }));
    return { key: disc.group.key, x: cx, y: cy, width: disc.radius * 2, height: disc.radius * 2 };
  });
  return { positions, boxes };
}
