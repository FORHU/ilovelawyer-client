import { describe, expect, it } from "vitest";
import type { DocumentGraph, EntityType, GraphNodeAttributes, LinkKind } from "../graph";
import { chromeInsets, defaultViewOptions, placeFocusCard, placeGroupLabels, entityKey, entityTypesIn, kindsIn, namesByDocument, searchMatches, toCanvasGraph, type GraphViewOptions } from "../graph-view";

function node(key: string, name: string, over: Partial<GraphNodeAttributes> = {}): DocumentGraph["nodes"][number] {
  return {
    key,
    attributes: { name, mimeType: null, pageCount: 1, uploadedAt: "2026-12-01T00:00:00.000Z", degree: 1, community: null, pageRank: 0.5, entities: [], ...over },
  };
}

function edge(key: string, source: string, target: string, kind: LinkKind, weight = 0.8): DocumentGraph["edges"][number] {
  return { key, source, target, attributes: { kind, weight, confidence: weight, provenance: "EXTRACTED", reason: "", evidence: null } };
}

const maria = { id: "e1", type: "PERSON" as EntityType, name: "Maria Reyes" };
const amount = { id: "e2", type: "AMOUNT" as EntityType, name: "GBP 1200.00" };

const graph: DocumentGraph = {
  options: { type: "undirected", multi: true, allowSelfLoops: false },
  attributes: { caseId: "c1", documentCount: 4, linkCount: 2, communities: [{ id: "g1", label: "Rent", size: 2 }], build: { version: 1, finishedAt: null } },
  nodes: [
    node("a", "Lease.pdf", { community: "g1", entities: [maria, amount] }),
    node("b", "Invoice 4471.pdf", { community: "g1", entities: [maria] }),
    node("c", "Email to landlord.eml", { entities: [amount] }),
    node("d", "Photo.jpg", { degree: 0 }),
  ],
  edges: [edge("1", "a", "b", "SHARES_ENTITY"), edge("2", "b", "c", "SAME_THREAD")],
};

const options = (over: Partial<GraphViewOptions> = {}): GraphViewOptions => ({ ...defaultViewOptions(graph), ...over });

describe("graph view", () => {
  it("draws every document and link by default, coloured by group", () => {
    const canvas = toCanvasGraph(graph, options());
    expect(canvas.nodes.map((n) => [n.key, n.group])).toEqual([["a", 0], ["b", 0], ["c", -1], ["d", -1]]);
    expect(canvas.edges.map((e) => e.key)).toEqual(["a|b", "b|c"]);
  });

  it("carries each document's page count, for its small dots", () => {
    const paged = { ...graph, nodes: [node("a", "Lease.pdf", { pageCount: 9 }), node("b", "Note.txt", { pageCount: null })], edges: [] };
    expect(toCanvasGraph(paged, options()).nodes.map((n) => [n.key, n.pages])).toEqual([["a", 9], ["b", 0]]);
  });

  it("hides a kind of link, and then the documents left with no link when asked", () => {
    const noThreads = options({ kinds: new Set<LinkKind>(["SHARES_ENTITY"]) });
    expect(toCanvasGraph(graph, noThreads).edges.map((e) => e.key)).toEqual(["a|b"]);
    expect(toCanvasGraph(graph, { ...noThreads, hideOrphans: true }).nodes.map((n) => n.key)).toEqual(["a", "b"]);
  });

  it("keeps a local graph's centre even when its links are filtered out", () => {
    const local = { ...graph, attributes: { ...graph.attributes, centerId: "d" } };
    expect(toCanvasGraph(local, options({ hideOrphans: true })).nodes.map((n) => n.key)).toContain("d");
  });

  it("adds a dot for each chosen kind of name mentioned in two or more documents, joined to them", () => {
    const canvas = toCanvasGraph(graph, options({ entityTypes: new Set<EntityType>(["PERSON"]) }));
    const dot = canvas.nodes.find((n) => n.key === entityKey("e1"));
    expect(dot).toMatchObject({ label: "Maria Reyes", kind: "entity" });
    expect(canvas.nodes.some((n) => n.key === entityKey("e2"))).toBe(false);
    expect(canvas.edges.filter((e) => e.source === entityKey("e1")).map((e) => e.target)).toEqual(["a", "b"]);
  });

  it("counts a link to a name dot as a link when hiding documents with none", () => {
    const canvas = toCanvasGraph(graph, options({ kinds: new Set(), entityTypes: new Set<EntityType>(["AMOUNT"]), hideOrphans: true }));
    expect(canvas.nodes.filter((n) => n.kind === "document").map((n) => n.key)).toEqual(["a", "c"]);
  });

  it("lists the kinds of link and of name the graph has, for the filters", () => {
    expect(kindsIn(graph)).toEqual(["SAME_THREAD", "SHARES_ENTITY"]);
    expect(entityTypesIn(graph)).toEqual(["PERSON", "AMOUNT"]);
  });

  it("finds dots by every word of the search, ignoring case and accents", () => {
    const nodes = toCanvasGraph(graph, options({ entityTypes: new Set<EntityType>(["PERSON"]) })).nodes;
    expect(searchMatches(nodes, "  ")).toBe(null);
    expect([...searchMatches(nodes, "invoice 4471")!]).toEqual(["b"]);
    expect([...searchMatches(nodes, "MARÍA")!]).toEqual([entityKey("e1")]);
  });

  it("finds documents by the people they name, not only by file name", () => {
    const nodes = toCanvasGraph(graph, options()).nodes;
    expect([...searchMatches(nodes, "reyes")!]).toEqual([]);
    expect([...searchMatches(nodes, "reyes", namesByDocument(graph))!]).toEqual(["a", "b"]);
    expect([...searchMatches(nodes, "lease maria", namesByDocument(graph))!]).toEqual(["a"]);
  });

  it("lists only the people and organisations each document names, for the search", () => {
    const names = namesByDocument(graph);
    expect(names.get("a")).toEqual(["Maria Reyes"]);
    expect(names.get("c")).toEqual([]);
  });
});

describe("chromeInsets", () => {
  const stage = { top: 100, bottom: 900, left: 0, right: 1200 };
  const rect = (top: number, bottom: number) => ({ top, bottom, left: 10, right: 400 });

  it("keeps the case clear of the controls laid over the top and bottom of the graph", () => {
    const insets = chromeInsets(stage, [
      { rect: rect(110, 160), edge: "top" },
      { rect: rect(150, 220), edge: "top" },
      { rect: rect(820, 880), edge: "bottom" },
    ]);
    expect(insets).toEqual({ top: 120, right: 0, bottom: 80, left: 0 });
  });

  it("leaves out hidden controls and any that would take half the stage", () => {
    const insets = chromeInsets(stage, [
      { rect: { top: 0, bottom: 0, left: 0, right: 0 }, edge: "top" },
      { rect: rect(100, 600), edge: "top" },
      { rect: rect(950, 990), edge: "bottom" },
    ]);
    expect(insets).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });
  });
});

describe("placeFocusCard", () => {
  const base = { radius: 10, width: 260, height: 278, gap: 12, top: 76, bottom: 150, stageWidth: 1200, stageHeight: 500 };

  it("puts the card above the dot where it fits", () => {
    expect(placeFocusCard({ ...base, x: 600, y: 450 })).toEqual({ side: "above", left: 470, top: 150 });
  });

  it("puts it under the dot where only that fits", () => {
    expect(placeFocusCard({ ...base, x: 600, y: 40 })).toEqual({ side: "below", left: 470, top: 62 });
  });

  it("puts it beside the dot, clear of the bottom bars, where neither fits", () => {
    const placed = placeFocusCard({ ...base, x: 600, y: 250 });
    expect(placed.side).toBe("right");
    expect(placed.left).toBe(622);
    expect(placed.top).toBe(76);
  });

  it("goes left of the dot on the stage's right half", () => {
    expect(placeFocusCard({ ...base, x: 700, y: 250 }).side).toBe("left");
    const placed = placeFocusCard({ ...base, x: 1100, y: 250 });
    expect(placed.side).toBe("left");
    expect(placed.left).toBe(1100 - 10 - 12 - 260);
  });

  it("keeps the card level with the dot when the stage has room", () => {
    const placed = placeFocusCard({ ...base, stageHeight: 560, bottom: 0, top: 0, x: 500, y: 280 });
    expect(placed).toEqual({ side: "right", left: 522, top: 141 });
  });
});

describe("placeGroupLabels", () => {
  const area = { left: 0, right: 1000, top: 0, bottom: 800 };
  const centre = { x: 500, y: 400 };
  const box = (cx: number, cy: number, r = 30) => ({ left: cx - r, right: cx + r, top: cy - r, bottom: cy + r });
  const overlaps = (a: { left: number; top: number; right: number; bottom: number }, b: { left: number; top: number; right: number; bottom: number }) =>
    a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

  it("puts each label on the side of its group facing out of the ring", () => {
    const placed = placeGroupLabels({
      candidates: [
        { key: "top", box: box(500, 150), width: 120, height: 26 },
        { key: "right", box: box(750, 400), width: 120, height: 26 },
        { key: "bottom", box: box(500, 650), width: 120, height: 26 },
        { key: "left", box: box(250, 400), width: 120, height: 26 },
      ],
      centre,
      area,
      gap: 8,
    });
    const at = new Map(placed.map((p) => [p.key, p]));
    expect(at.get("top")).toEqual({ key: "top", left: 440, top: 86 });
    expect(at.get("right")).toEqual({ key: "right", left: 788, top: 387 });
    expect(at.get("bottom")).toEqual({ key: "bottom", left: 440, top: 688 });
    expect(at.get("left")).toEqual({ key: "left", left: 92, top: 387 });
  });

  // Groups packed tight on a small ring, as when the view is zoomed far out.
  const ring = (n: number) =>
    Array.from({ length: n }, (_, i) => {
      const a = (i / n) * 2 * Math.PI;
      return { key: `g${i}`, box: box(500 + 60 * Math.sin(a), 400 - 60 * Math.cos(a), 10), width: 140, height: 26 };
    });

  it("when names won't fit beside a small ring, puts every one in a column either side, with a line to its group", () => {
    const candidates = ring(12);
    const placed = placeGroupLabels({ candidates, centre, area, gap: 8 });
    expect(placed).toHaveLength(12);
    const rects = placed.map((p) => ({ left: p.left, top: p.top, right: p.left + 140, bottom: p.top + 26 }));
    for (const [i, r] of rects.entries()) {
      for (const c of candidates) expect(overlaps(r, c.box)).toBe(false);
      for (const other of rects.slice(i + 1)) expect(overlaps(r, other)).toBe(false);
      expect(r.top).toBeGreaterThanOrEqual(area.top);
      expect(r.bottom).toBeLessThanOrEqual(area.bottom);
    }
    for (const p of placed) {
      const group = candidates.find((c) => c.key === p.key)!;
      expect(p.line).toBeDefined();
      // The line starts at the label's inner edge and ends on its own group's block.
      expect([p.left, p.left + 140]).toContain(p.line!.x1);
      // (Within a pixel: the ends are rounded to whole pixels.)
      expect(p.line!.x2).toBeGreaterThanOrEqual(group.box.left - 1);
      expect(p.line!.x2).toBeLessThanOrEqual(group.box.right + 1);
      expect(p.line!.y2).toBeGreaterThanOrEqual(group.box.top - 1);
      expect(p.line!.y2).toBeLessThanOrEqual(group.box.bottom + 1);
    }
    // Right of the ring on the right, left of it on the left.
    expect(placed.find((p) => p.key === "g3")!.left).toBeGreaterThan(560);
    expect(placed.find((p) => p.key === "g9")!.left + 140).toBeLessThan(440);
  });

  it("leaves out the smallest groups' names when the columns can't hold them all", () => {
    const placed = placeGroupLabels({ candidates: ring(12), centre, area: { ...area, top: 330, bottom: 470 }, gap: 8 });
    expect(placed.length).toBeGreaterThan(0);
    expect(placed.length).toBeLessThan(12);
    expect(placed.map((p) => p.key)).toEqual(ring(12).slice(0, placed.length).map((c) => c.key).filter((k) => placed.some((p) => p.key === k)));
  });

  it("keeps labels inside the clear part of the stage", () => {
    const placed = placeGroupLabels({
      candidates: [{ key: "top", box: box(500, 60), width: 120, height: 26 }],
      centre,
      area: { ...area, top: 76 },
      gap: 8,
    });
    // No room above or beside it under the bar, so it goes below the group instead.
    expect(placed).toEqual([{ key: "top", left: 440, top: 98 }]);
  });

  it("puts labels over their blocks first when asked", () => {
    const placed = placeGroupLabels({ candidates: [{ key: "right", box: box(750, 400), width: 120, height: 26 }], centre, area, gap: 8, above: true });
    expect(placed).toEqual([{ key: "right", left: 690, top: 336 }]);
  });
});
