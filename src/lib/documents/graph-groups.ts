import type { DocumentGraph } from "./graph";
import { documentDay } from "./document-date";
import type { CaseMapSource, CaseMapStatus } from "@/lib/cases/case-map";

// "Group by" for the case graph: the documents sorted into groups (all together, or by topic, file type,
// month or the person they mention), each group a circle of documents, the circles side by side in rows. Neighbours sit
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
  /** Spaced for a screen (see `RowRoom`): everything drawn, the names over the groups included, in graph
   * units; framing it into that room shows every name at the scale the groups were spaced for. */
  frame?: { x: number; y: number; width: number; height: number };
  /** How far apart neighbouring documents in a group are, in graph units (`SPACING` unless spread out). */
  pitch?: number;
}

/** The screen room the groups are spaced for, in pixels: the part of the stage the controls leave clear,
 * each group's name pill width, and the pill's height, gap and how far a dot draws past its centre. */
export interface RowRoom {
  width: number;
  height: number;
  labelWidths: ReadonlyMap<string, number>;
  labelHeight: number;
  gap: number;
  dotReach: number;
}

/** Neighbouring dots in a group sit at least this far apart on screen: a dot across, both ways, and a gap. */
export function dotPitch(room: Pick<RowRoom, "dotReach" | "gap">): number {
  return room.dotReach * 2 + room.gap;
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

/** Room between two groups side by side, and between two rows (where each group's name sits above it). */
const COLUMN_GAP = SPACING * 3;
const ROW_GAP = SPACING * 4;
/** The shape the groups aim for, width over height: the stage is wide, so the rows are too. */
const ROW_ASPECT = 3;

/** Each group as a circle of documents, the first (most important) in the middle. The circles sit side by
 * side in the groups' order (earliest first by date), left to right, each level with its row's middle and
 * with room above it for its name. Many groups wrap onto more rows, top to bottom, as few as keep the
 * whole about as wide as the stage; the rows are filled evenly, the first ones taking any extra. */
export function arrangeGroups(groups: readonly Pick<DocumentGroup, "key" | "documentIds">[], room?: RowRoom | null): Arrangement {
  const discs = groups.map((g) => ({ group: g, ...discPoints(g.documentIds.length) }));
  const positions = new Map<string, Point>();
  if (!discs.length) return { positions, boxes: [] };
  if (room && room.width > 0 && room.height > 0) return arrangeForRoom(discs, room);

  const split = (rowCount: number) => splitRows(discs, rowCount);
  const rowWidth = (row: typeof discs) => row.reduce((sum, d) => sum + d.radius * 2, 0) + COLUMN_GAP * (row.length - 1);
  const rowHeight = (row: typeof discs) => Math.max(...row.map((d) => d.radius * 2));
  const size = (rows: (typeof discs)[]) => ({
    width: Math.max(...rows.map(rowWidth)),
    // Each row has its names' room above it.
    height: rows.reduce((sum, row) => sum + rowHeight(row) + ROW_GAP, 0),
  });
  let rows = split(1);
  let best = Infinity;
  for (let count = 1; count <= discs.length; count++) {
    const candidate = split(count);
    const { width, height } = size(candidate);
    const score = Math.max(width / ROW_ASPECT, height);
    if (score < best - 1e-9) {
      best = score;
      rows = candidate;
    }
  }

  // y grows upwards: the first row at the top. Each row centred across, the whole centred on the origin.
  const total = size(rows);
  const boxes: GroupBox[] = [];
  let top = total.height / 2;
  for (const row of rows) {
    const height = rowHeight(row);
    const cy = top - ROW_GAP / 2 - height / 2;
    let x = -rowWidth(row) / 2;
    for (const disc of row) {
      const cx = x + disc.radius;
      disc.group.documentIds.forEach((id, n) => positions.set(id, { x: cx + disc.points[n].x, y: cy + disc.points[n].y }));
      boxes.push({ key: disc.group.key, x: cx, y: cy, width: disc.radius * 2, height: disc.radius * 2 });
      x += disc.radius * 2 + COLUMN_GAP;
    }
    top -= height + ROW_GAP;
  }
  return { positions, boxes };
}

type Disc = { group: Pick<DocumentGroup, "key" | "documentIds">; points: Point[]; radius: number };

/** The discs in `rowCount` rows, in order, filled evenly: the first rows take any extra. */
function splitRows<T>(discs: readonly T[], rowCount: number): T[][] {
  const rows: T[][] = [];
  let at = 0;
  for (let r = 0; r < rowCount; r++) {
    const size = Math.ceil((discs.length - at) / (rowCount - r));
    rows.push(discs.slice(at, at + size));
    at += size;
  }
  return rows;
}

/**
 * Rows spaced for a screen. Each group takes a slot as wide as its circle or its name, whichever is wider
 * on screen, so every name fits over its group without touching its neighbours'. The number of rows is
 * the one that lets the groups draw biggest in the room (`scale`, pixels per graph unit); a name keeps its
 * pixel size at any zoom, so the slots are worked out in pixels at that scale and turned back into units.
 */
function arrangeForRoom(discs: Disc[], room: RowRoom): Arrangement {
  // Zoomed out, the dots keep their size on screen while the groups shrink, so a group spreads its
  // documents out to keep a gap between neighbours: the full gap where the room allows it, less where it
  // doesn't, and none (the tightest packing) only when even that can't fit every name.
  const full = dotPitch(room);
  for (const share of [1, 0.75, 0.5, 0.35]) {
    const spaced = arrangeWithPitch(discs, room, full * share);
    if (spaced.fitted) return spaced.arrangement;
  }
  return arrangeWithPitch(discs, room, 0).arrangement;
}

/** `arrangeForRoom` with neighbouring dots at least `pitch` pixels apart at the scale the room fits. */
function arrangeWithPitch(discs: Disc[], room: RowRoom, pitch: number): { arrangement: Arrangement; fitted: boolean } {
  const { gap, labelHeight, dotReach } = room;
  const columnGap = gap * 3;
  const rowGap = gap * 3;
  // A row's band for its names, over its circles.
  const band = labelHeight + gap;
  const spreadAt = (scale: number) => Math.max(1, pitch / (scale * SPACING));
  const circle = (d: Disc, scale: number) => d.radius * 2 * scale * spreadAt(scale);
  const label = (d: Disc) => room.labelWidths.get(d.group.key) ?? 0;
  const slot = (d: Disc, scale: number) => Math.max(circle(d, scale) + dotReach * 2, label(d));
  const rowHeight = (row: Disc[], scale: number) => band + Math.max(...row.map((d) => circle(d, scale))) + dotReach * 2;
  const widthAt = (rows: Disc[][], scale: number) => Math.max(...rows.map((row) => row.reduce((sum, d) => sum + slot(d, scale), 0) + columnGap * (row.length - 1)));
  const heightAt = (rows: Disc[][], scale: number) => rows.reduce((sum, row) => sum + rowHeight(row, scale), 0) + rowGap * (rows.length - 1);
  const fits = (rows: Disc[][], scale: number) => widthAt(rows, scale) <= room.width && heightAt(rows, scale) <= room.height;

  let rows = splitRows(discs, 1);
  let scale = -Infinity;
  // When no number of rows fits every name, the one that overflows the room least.
  let overflow = Infinity;
  for (let count = 1; count <= discs.length; count++) {
    const candidate = splitRows(discs, count);
    const tiny = 1e-6;
    if (!fits(candidate, tiny)) {
      const over = Math.max(widthAt(candidate, tiny) / room.width, heightAt(candidate, tiny) / room.height);
      if (scale === -Infinity && over < overflow) {
        overflow = over;
        rows = candidate;
      }
      continue;
    }
    let low = tiny;
    let high = 1;
    while (fits(candidate, high) && high < 1e6) high *= 2;
    for (let i = 0; i < 50; i++) {
      const mid = (low + high) / 2;
      if (fits(candidate, mid)) low = mid;
      else high = mid;
    }
    // Fewer rows unless more let the groups draw clearly bigger.
    if (low > scale * 1.02) {
      scale = low;
      rows = candidate;
    }
  }
  const fitted = scale !== -Infinity;
  if (!fitted) {
    // Nothing fits: space the circles as if the names were as small as they can be and let the fit shrink it.
    scale = 1;
  }

  const positions = new Map<string, Point>();
  const boxes: GroupBox[] = [];
  const spread = spreadAt(scale);
  const width = widthAt(rows, scale) / scale;
  const height = heightAt(rows, scale) / scale;
  // y grows upwards: the first row at the top. Each row centred across, the whole centred on the origin.
  let top = height / 2;
  for (const row of rows) {
    const rowUnits = rowHeight(row, scale) / scale;
    const circles = rowUnits - band / scale;
    const cy = top - band / scale - circles / 2;
    let x = -(row.reduce((sum, d) => sum + slot(d, scale), 0) + columnGap * (row.length - 1)) / scale / 2;
    for (const disc of row) {
      const cx = x + slot(disc, scale) / scale / 2;
      disc.group.documentIds.forEach((id, n) => positions.set(id, { x: cx + disc.points[n].x * spread, y: cy + disc.points[n].y * spread }));
      boxes.push({ key: disc.group.key, x: cx, y: cy, width: disc.radius * 2 * spread, height: disc.radius * 2 * spread });
      x += (slot(disc, scale) + columnGap) / scale;
    }
    top -= rowUnits + rowGap / scale;
  }
  return { arrangement: { positions, boxes, frame: { x: 0, y: 0, width, height }, pitch: SPACING * spread }, fitted };
}
