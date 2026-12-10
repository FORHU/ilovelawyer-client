import { describe, expect, it } from "vitest";
import type { DocumentGraph, EntityType, GraphNodeAttributes } from "../graph";
import { arrangeGroups, discPoints, fileKind, groupDocuments, SPACING } from "../graph-groups";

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

  it("groups by upload day, earliest first, and by month once there are too many days", () => {
    const days = graphOf([node("b", "B", { uploadedAt: "2026-12-03T10:00:00Z" }), node("a", "A", { uploadedAt: "2026-12-01T10:00:00Z" })]);
    expect(groupDocuments(days, "date").map((g) => [g.name, g.documentIds])).toEqual([
      [{ kind: "date", start: "2026-12-01", unit: "day" }, ["a"]],
      [{ kind: "date", start: "2026-12-03", unit: "day" }, ["b"]],
    ]);
    const spread = graphOf(Array.from({ length: 14 }, (_, i) => node(`n${i}`, `N${i}`, { uploadedAt: `2026-${i < 7 ? "11" : "12"}-${String(i + 1).padStart(2, "0")}T00:00:00Z` })));
    expect(groupDocuments(spread, "date").map((g) => g.key)).toEqual(["date:2026-11-01", "date:2026-12-01"]);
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

  it("puts the circles in one row, left to right in the groups' order, without overlapping", () => {
    const { boxes } = arrangeGroups(Array.from({ length: 6 }, (_, i) => ({ key: `d${i}`, documentIds: Array.from({ length: i * 4 + 1 }, (_, j) => `n${i}-${j}`) })));
    expect(new Set(boxes.map((b) => b.y))).toEqual(new Set([0]));
    for (let i = 1; i < boxes.length; i++) expect(boxes[i].x - boxes[i].width / 2).toBeGreaterThan(boxes[i - 1].x + boxes[i - 1].width / 2);
  });
});
