import { describe, expect, it } from "vitest";
import type { DocumentGraph, EntityType, GraphNodeAttributes } from "../graph";
import { arrangeGroups, discPoints, dotPitch, fileKind, groupDocuments, MAIN_GROUP_MODES, MORE_GROUP_MODES, SPACING, weekStart } from "../graph-groups";

function node(key: string, name: string, over: Partial<GraphNodeAttributes> = {}): DocumentGraph["nodes"][number] {
  return {
    key,
    attributes: { name, mimeType: null, pageCount: 1, uploadedAt: "2026-12-01T09:00:00.000Z", degree: 1, community: null, pageRank: 0.5, entities: [], ...over },
  };
}

const person = (id: string, name: string, type: EntityType = "PERSON") => ({ id, type, name });

function graphOf(nodes: DocumentGraph["nodes"], communities: DocumentGraph["attributes"]["communities"] = []): DocumentGraph {
  return {
    options: { type: "undirected", multi: true, allowSelfLoops: false },
    attributes: { caseId: "c1", documentCount: nodes.length, linkCount: 0, communities, build: { version: 1, finishedAt: null } },
    nodes,
    edges: [],
  };
}

describe("group by", () => {
  it("groups by topic in graphify's order, the most important first, with the rest last", () => {
    const graph = graphOf(
      [node("a", "A.pdf", { community: "g2" }), node("b", "B.pdf", { community: "g1", pageRank: 0.2 }), node("c", "C.pdf", { community: "g1", pageRank: 0.9 }), node("d", "D.pdf")],
      [
        { id: "g1", label: "Rent", size: 2 },
        { id: "g2", label: null, size: 1 },
      ],
    );
    expect(groupDocuments(graph, "topic").map((g) => [g.key, g.color, g.documentIds])).toEqual([
      ["topic:g1", 0, ["c", "b"]],
      ["topic:g2", 1, ["a"]],
      ["topic:none", -1, ["d"]],
    ]);
  });

  it("groups by file type, from the MIME type or else the name", () => {
    expect(fileKind("application/pdf", "x")).toBe("pdf");
    expect(fileKind(null, "Notice.DOCX")).toBe("word");
    expect(fileKind("image/png", "x")).toBe("image");
    expect(fileKind(null, "thing.bin")).toBe("other");
    const graph = graphOf([node("a", "a.png"), node("b", "b.pdf"), node("c", "c.pdf")]);
    expect(groupDocuments(graph, "type").map((g) => [g.key, g.documentIds.length])).toEqual([
      ["file:pdf", 2],
      ["file:image", 1],
    ]);
  });

  it("groups by upload month, earliest first, with this week's uploads last", () => {
    const now = new Date("2026-12-16T12:00:00Z");
    const graph = graphOf([
      node("w", "W", { uploadedAt: "2026-12-15T10:00:00Z" }),
      node("d", "D", { uploadedAt: "2026-12-03T10:00:00Z" }),
      node("n", "N", { uploadedAt: "2026-11-20T10:00:00Z" }),
      node("m", "M", { uploadedAt: "2026-12-14T00:00:00Z" }),
    ]);
    expect(groupDocuments(graph, "date", now, "UTC").map((g) => [g.key, g.name, g.documentIds])).toEqual([
      ["date:2026-11-01", { kind: "month", start: "2026-11-01" }, ["n"]],
      ["date:2026-12-01", { kind: "month", start: "2026-12-01" }, ["d"]],
      ["date:thisWeek", { kind: "thisWeek" }, ["m", "w"]],
    ]);
  });

  it("merges the oldest months into one Before group, 12 groups at most", () => {
    const now = new Date("2026-12-16T12:00:00Z");
    // 14 months, Nov 2025 to Dec 2026 (the 1st, so not this week), plus one upload this week.
    const months = Array.from({ length: 14 }, (_, i) => {
      const d = new Date(Date.UTC(2025, 10 + i, 1));
      return node(`m${i}`, `M${i}`, { uploadedAt: d.toISOString() });
    });
    const groups = groupDocuments(graphOf([...months, node("w", "W", { uploadedAt: "2026-12-15T00:00:00Z" })]), "date", now, "UTC");
    expect(groups).toHaveLength(12);
    expect(groups[0].key).toBe("date:before");
    expect(groups[0].name).toEqual({ kind: "before", start: "2026-03-01" });
    expect(groups[0].documentIds).toEqual(["m0", "m1", "m2", "m3"]);
    expect(groups[1].key).toBe("date:2026-03-01");
    expect(groups.at(-1)!.key).toBe("date:thisWeek");
  });

  it("puts a document with no upload date in the oldest group", () => {
    const now = new Date("2026-12-16T12:00:00Z");
    const graph = graphOf([node("x", "X", { uploadedAt: "" }), node("a", "A", { uploadedAt: "2026-10-05T00:00:00Z" }), node("b", "B", { uploadedAt: "2026-11-05T00:00:00Z" })]);
    expect(groupDocuments(graph, "date", now, "UTC").map((g) => [g.key, g.documentIds])).toEqual([
      ["date:2026-10-01", ["x", "a"]],
      ["date:2026-11-01", ["b"]],
    ]);
  });

  it("puts every document in one group for All together", () => {
    const graph = graphOf([node("a", "A", { pageRank: 0.1 }), node("b", "B", { pageRank: 0.9 })]);
    expect(groupDocuments(graph, "all").map((g) => [g.key, g.name, g.documentIds])).toEqual([["all", { kind: "all" }, ["b", "a"]]]);
  });

  it("starts the week on Monday", () => {
    expect(weekStart(new Date("2026-12-16T12:00:00Z"), "UTC")).toBe("2026-12-14");
    expect(weekStart(new Date("2026-12-14T00:00:00Z"), "UTC")).toBe("2026-12-14");
    expect(weekStart(new Date("2026-12-20T23:59:00Z"), "UTC")).toBe("2026-12-14");
  });

  it("starts the week on the viewer's own Monday", () => {
    // 23:00 UTC on Sunday is already 08:00 on Monday in Seoul.
    expect(weekStart(new Date("2026-12-13T23:00:00Z"), "Asia/Seoul")).toBe("2026-12-14");
    expect(weekStart(new Date("2026-12-13T23:00:00Z"), "UTC")).toBe("2026-12-07");
  });

  it("files an upload by the viewer's own day and month", () => {
    const now = new Date("2026-12-16T03:00:00Z");
    const graph = graphOf([
      // Monday 08:00 in Seoul, still Sunday in UTC: this week in Seoul.
      node("mon", "Mon", { uploadedAt: "2026-12-13T23:00:00Z" }),
      // 1 December 02:00 in Seoul, still 30 November in UTC: December in Seoul.
      node("dec", "Dec", { uploadedAt: "2026-11-30T17:00:00Z" }),
    ]);
    expect(groupDocuments(graph, "date", now, "Asia/Seoul").map((g) => [g.key, g.documentIds])).toEqual([
      ["date:2026-12-01", ["dec"]],
      ["date:thisWeek", ["mon"]],
    ]);
    expect(groupDocuments(graph, "date", now, "UTC").map((g) => [g.key, g.documentIds])).toEqual([
      ["date:2026-11-01", ["dec"]],
      ["date:2026-12-01", ["mon"]],
    ]);
  });

  it("groups a document by the day it's about when the case found one, else by its upload day", () => {
    const now = new Date("2026-12-16T09:00:00Z"); // a Wednesday
    const uploadedAt = "2026-12-15T08:00:00Z"; // all uploaded this week, in one go
    const graph = graphOf([
      node("march", "Rent receipt March", { uploadedAt, documentDate: "2025-03-01" }),
      node("april", "Rent receipt April", { uploadedAt, documentDate: "2025-04-01" }),
      node("photo", "Photo", { uploadedAt, documentDate: null }),
      node("odd", "Odd date", { uploadedAt, documentDate: "soon" }),
    ]);
    expect(groupDocuments(graph, "date", now, "UTC").map((g) => [g.key, g.documentIds])).toEqual([
      ["date:2025-03-01", ["march"]],
      ["date:2025-04-01", ["april"]],
      ["date:thisWeek", ["odd", "photo"]],
    ]);
    // The day it's about is a calendar day, the same in every time zone.
    expect(groupDocuments(graph, "date", now, "America/Los_Angeles")[0].documentIds).toEqual(["march"]);
  });

  it("falls back to the latest date a document mentions, then a date in its file name", () => {
    const now = new Date("2026-12-16T09:00:00Z");
    const uploadedAt = "2026-12-15T08:00:00Z";
    const date = (name: string) => ({ id: name, type: "DATE" as EntityType, name });
    const graph = graphOf([
      node("search", "deposit-scheme-search.pdf", { uploadedAt, entities: [date("1 Mar 2025"), date("20 March 2026"), date("21 December 2026")] }),
      node("receipt", "rent-receipt-03-may-2025.pdf", { uploadedAt }),
      node("photo", "IMG_0042.jpg", { uploadedAt }),
    ]);
    expect(groupDocuments(graph, "date", now, "UTC").map((g) => [g.key, g.documentIds])).toEqual([
      ["date:2025-05-01", ["receipt"]],
      ["date:2026-03-01", ["search"]],
      ["date:thisWeek", ["photo"]],
    ]);
  });

  it("splits the menu into the main modes and More", () => {
    expect(MAIN_GROUP_MODES).toEqual(["all", "type", "date", "person", "status", "source"]);
    expect(MORE_GROUP_MODES).toEqual(["links", "topic"]);
  });

  it("puts dates after this week in their own group, last", () => {
    const now = new Date("2026-12-16T09:00:00Z"); // a Wednesday
    const graph = graphOf([
      node("hearing", "Hearing", { uploadedAt: "2026-12-30T00:00:00Z" }),
      node("thu", "Thursday", { uploadedAt: "2026-12-17T00:00:00Z" }),
      node("old", "Old", { uploadedAt: "2026-11-02T00:00:00Z" }),
    ]);
    expect(groupDocuments(graph, "date", now, "UTC").map((g) => [g.key, g.documentIds])).toEqual([
      ["date:2026-11-01", ["old"]],
      ["date:thisWeek", ["thu"]],
      ["date:upcoming", ["hearing"]],
    ]);
  });

  it("groups by the case map's status, in the order that matters to the client", () => {
    const item = (status: "need" | "new" | "seen" | "missing" | "none", source: "upload" | "email" | "intake" | "lawyer" = "upload") => ({
      item: { kind: "doc" as const, status, source, quote: null, people: [], mapId: "x" },
    });
    const graph = graphOf([
      node("a", "A", item("seen", "email")),
      node("b", "B", item("need", "lawyer")),
      node("c", "C", item("none")),
      node("d", "D", item("missing", "intake")),
      node("e", "E", item("new")),
      node("f", "F"),
    ]);
    expect(groupDocuments(graph, "status").map((g) => [g.key, [...g.documentIds].sort()])).toEqual([
      ["status:need", ["b"]],
      ["status:new", ["e"]],
      ["status:seen", ["a"]],
      ["status:missing", ["d"]],
      ["status:none", ["c", "f"]],
    ]);
    expect(groupDocuments(graph, "source").map((g) => [g.name, [...g.documentIds].sort()])).toEqual([
      [{ kind: "source", source: "upload" }, ["c", "e", "f"]],
      [{ kind: "source", source: "email" }, ["a"]],
      [{ kind: "source", source: "intake" }, ["d"]],
      [{ kind: "source", source: "lawyer" }, ["b"]],
    ]);
  });

  it("groups by the person a document names who is most common, skipping one named nearly everywhere", () => {
    const client = person("p0", "Amira Khan");
    const hughes = person("p1", "Mr Hughes");
    const priya = person("p2", "Priya Shah");
    const graph = graphOf([
      node("a", "A", { entities: [client, hughes] }),
      node("b", "B", { entities: [client, hughes, priya] }),
      node("c", "C", { entities: [client, priya] }),
      node("d", "D", { entities: [client] }),
      node("e", "E", { entities: [person("o1", "Kestrel Lettings", "ORGANIZATION")] }),
      node("f", "F", { entities: [client] }),
      node("g", "G", { entities: [client] }),
    ]);
    const groups = groupDocuments(graph, "person").map((g) => [g.name, [...g.documentIds].sort()]);
    expect(groups).toEqual([
      // Amira is in 6 of 7 documents: only where nobody else is named does a document go with her.
      [{ kind: "person", name: "Amira Khan" }, ["d", "f", "g"]],
      [{ kind: "person", name: "Mr Hughes" }, ["a", "b"]],
      [{ kind: "person", name: "Kestrel Lettings" }, ["e"]],
      [{ kind: "person", name: "Priya Shah" }, ["c"]],
    ]);
    expect(groupDocuments(graphOf([node("x", "X")]), "person").map((g) => g.name)).toEqual([{ kind: "noPerson" }]);
  });
});

describe("group layout", () => {
  it("packs a group's documents in a circle, no two closer than the spacing, the first in the middle", () => {
    const { points, radius } = discPoints(19);
    expect(points[0]).toEqual({ x: 0, y: 0 });
    for (const p of points) expect(Math.hypot(p.x, p.y)).toBeLessThanOrEqual(radius);
    for (let i = 0; i < points.length; i++)
      for (let j = i + 1; j < points.length; j++) expect(Math.hypot(points[i].x - points[j].x, points[i].y - points[j].y)).toBeGreaterThan(SPACING * 0.99);
    // 19 is a full hexagon: two rings around the middle.
    expect(radius).toBeCloseTo(2 * SPACING + SPACING / 2, 5);
  });

  it("gives every document its own place inside its group's circle", () => {
    const groups = [
      { key: "g1", documentIds: ["a", "b", "c", "d", "e"] },
      { key: "g2", documentIds: ["f", "g"] },
      { key: "g3", documentIds: ["h"] },
    ];
    const { positions, boxes } = arrangeGroups(groups);
    expect(positions.size).toBe(8);
    const cells = [...positions.values()].map((p) => `${p.x.toFixed(3)},${p.y.toFixed(3)}`);
    expect(new Set(cells).size).toBe(8);
    for (const g of groups) {
      const box = boxes.find((b) => b.key === g.key)!;
      for (const id of g.documentIds) {
        const p = positions.get(id)!;
        expect(Math.hypot(p.x - box.x, p.y - box.y)).toBeLessThanOrEqual(box.width / 2);
      }
    }
  });

  const sized = (prefix: string, sizes: number[]) => sizes.map((n, i) => ({ key: `${prefix}${i}`, documentIds: Array.from({ length: n }, (_, j) => `${prefix}${i}-${j}`) }));

  it("sets the circles side by side in order, left to right, without overlapping", () => {
    for (const count of [2, 4, 9, 13]) {
      const { boxes } = arrangeGroups(sized("d", Array.from({ length: count }, (_, i) => (i === 1 ? 30 : i + 2))));
      expect(boxes.map((b) => b.key)).toEqual(Array.from({ length: count }, (_, i) => `d${i}`));
      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          const [a, b] = [boxes[i], boxes[j]];
          const apart = Math.abs(a.x - b.x) >= a.width / 2 + b.width / 2 + SPACING * 3 - 1e-6 || Math.abs(a.y - b.y) >= a.height / 2 + b.height / 2 + SPACING * 4 - 1e-6;
          expect(apart).toBe(true);
          // Later groups come after: further right on the same row, or on a lower row.
          if (Math.abs(a.y - b.y) < 1e-6 || Math.abs(a.y - b.y) < (a.height + b.height) / 2) expect(b.x).toBeGreaterThan(a.x);
          else expect(b.y).toBeLessThan(a.y);
        }
      }
    }
  });

  it("keeps a few groups on one row, as wide as it needs", () => {
    const { boxes } = arrangeGroups(sized("e", [7, 7, 7, 7]));
    expect(new Set(boxes.map((b) => b.y.toFixed(6))).size).toBe(1);
    expect(boxes[0].y).toBeCloseTo(0, 6);
    expect(boxes[0].x + boxes[3].x).toBeCloseTo(0, 6);
  });

  it("wraps many groups onto rows that fill evenly, the whole centred on the origin", () => {
    const { boxes } = arrangeGroups(sized("m", Array.from({ length: 13 }, () => 4)));
    const rows = [...new Set(boxes.map((b) => b.y.toFixed(6)))];
    expect(rows.length).toBeGreaterThan(1);
    const counts = rows.map((y) => boxes.filter((b) => b.y.toFixed(6) === y).length);
    expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1);
    // The first row is the top one, and it holds any extra.
    expect(Number(rows[0])).toBe(Math.max(...boxes.map((b) => b.y)));
    expect(counts[0]).toBe(Math.max(...counts));
    const left = Math.min(...boxes.map((b) => b.x - b.width / 2));
    const right = Math.max(...boxes.map((b) => b.x + b.width / 2));
    expect(left + right).toBeCloseTo(0, 6);
    // Wider than tall, as the stage is.
    const top = Math.max(...boxes.map((b) => b.y + b.height / 2));
    const bottom = Math.min(...boxes.map((b) => b.y - b.height / 2));
    expect(right - left).toBeGreaterThan(top - bottom);
  });

  describe("spaced for a screen", () => {
    const roomFor = (keys: string[], width: number, height: number, label = (i: number) => 100 + (i % 4) * 20) => ({
      width,
      height,
      labelWidths: new Map(keys.map((k, i) => [k, label(i)])),
      labelHeight: 26,
      gap: 8,
      dotReach: 10,
    });
    // Each name over its group at the scale the frame fits the room: none touching another or a circle.
    const check = (groups: ReturnType<typeof sized>, room: ReturnType<typeof roomFor>) => {
      const { boxes, frame } = arrangeGroups(groups, room);
      expect(frame).toBeDefined();
      const scale = Math.min(room.width / frame!.width, room.height / frame!.height);
      expect(frame!.width * scale).toBeLessThanOrEqual(room.width + 1e-6);
      expect(frame!.height * scale).toBeLessThanOrEqual(room.height + 1e-6);
      const circles = boxes.map((b) => ({
        left: b.x * scale - (b.width / 2) * scale - room.dotReach,
        right: b.x * scale + (b.width / 2) * scale + room.dotReach,
        top: -b.y * scale - (b.height / 2) * scale - room.dotReach,
        bottom: -b.y * scale + (b.height / 2) * scale + room.dotReach,
      }));
      const names = boxes.map((b, i) => {
        const w = room.labelWidths.get(b.key)!;
        const bottom = circles[i].top - room.gap;
        return { left: b.x * scale - w / 2, right: b.x * scale + w / 2, top: bottom - room.labelHeight, bottom };
      });
      const overlaps = (a: (typeof names)[number], b: (typeof names)[number]) => a.left < b.right - 1e-6 && b.left < a.right - 1e-6 && a.top < b.bottom - 1e-6 && b.top < a.bottom - 1e-6;
      for (let i = 0; i < names.length; i++) {
        // Inside the frame.
        expect(names[i].left).toBeGreaterThanOrEqual((-frame!.width / 2) * scale - 1e-6);
        expect(names[i].right).toBeLessThanOrEqual((frame!.width / 2) * scale + 1e-6);
        expect(names[i].top).toBeGreaterThanOrEqual((-frame!.height / 2) * scale - 1e-6);
        for (let j = 0; j < names.length; j++) {
          if (j > i) expect(overlaps(names[i], names[j])).toBe(false);
          expect(overlaps(names[i], circles[j])).toBe(false);
        }
      }
      return boxes;
    };

    it("puts a few groups in one row when the stage is wide", () => {
      const groups = sized("w", [6, 6, 10, 9, 8, 6]);
      const boxes = check(groups, roomFor(groups.map((g) => g.key), 1300, 400));
      expect(new Set(boxes.map((b) => b.y.toFixed(6))).size).toBe(1);
      expect(boxes.map((b) => b.key)).toEqual(groups.map((g) => g.key));
    });

    it("wraps many groups onto rows so every name fits over its group", () => {
      const groups = sized("y", [17, 2, 1, 3, 2, 2, 11, 3, 2, 1, 1, 1, 1]);
      const boxes = check(groups, roomFor(groups.map((g) => g.key), 1216, 262, (i) => [170, 120, 125, 140][i % 4]));
      expect(new Set(boxes.map((b) => b.y.toFixed(6))).size).toBeGreaterThan(1);
      expect(boxes.map((b) => b.key)).toEqual(groups.map((g) => g.key));
    });

    it("keeps a gap between neighbouring dots on screen when the room allows it", () => {
      const groups = sized("p", [18, 2, 1, 2, 3, 2, 13, 7, 1, 1, 1, 1]);
      const room = roomFor(groups.map((g) => g.key), 1216, 460, (i) => [170, 120, 125, 140][i % 4]);
      check(groups, room);
      const { positions, frame } = arrangeGroups(groups, room);
      const scale = Math.min(room.width / frame!.width, room.height / frame!.height);
      for (const group of groups) {
        const points = group.documentIds.map((id) => positions.get(id)!);
        for (let i = 0; i < points.length; i++) {
          for (let j = i + 1; j < points.length; j++) {
            const apart = Math.hypot(points[i].x - points[j].x, points[i].y - points[j].y) * scale;
            expect(apart).toBeGreaterThanOrEqual(dotPitch(room) - 1e-6);
          }
        }
      }
    });

    it("spreads the dots less in a short room, so every name still fits", () => {
      const groups = sized("q", [18, 2, 1, 2, 3, 2, 13, 7, 1, 1, 1, 1]);
      const room = roomFor(groups.map((g) => g.key), 1216, 262, (i) => [170, 120, 125, 140][i % 4]);
      check(groups, room);
      const roomy = arrangeGroups(groups, { ...room, height: 460 });
      const short = arrangeGroups(groups, room);
      const pxBetween = (a: typeof short) => a.pitch! * Math.min(room.width / a.frame!.width, a === short ? room.height / a.frame!.height : 460 / a.frame!.height);
      expect(pxBetween(short)).toBeLessThan(pxBetween(roomy));
    });

    it("still spaces every group when the names can't all fit", () => {
      const groups = sized("z", Array.from({ length: 12 }, () => 3));
      const { boxes, frame } = arrangeGroups(groups, roomFor(groups.map((g) => g.key), 300, 120));
      expect(boxes).toHaveLength(12);
      expect(frame).toBeDefined();
    });
  });

  it("places a single group at the origin", () => {
    const { boxes } = arrangeGroups([{ key: "only", documentIds: ["a", "b", "c"] }]);
    expect(boxes).toEqual([expect.objectContaining({ key: "only", x: 0, y: 0 })]);
  });
});
