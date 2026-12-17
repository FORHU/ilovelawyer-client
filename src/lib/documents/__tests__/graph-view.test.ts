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

  it("counts a control in a corner from its side when that keeps more of the stage clear", () => {
    const wide = { top: 0, bottom: 500, left: 0, right: 1500 };
    const insets = chromeInsets(wide, [
      // The bar, centred along the top.
      { rect: { top: 10, bottom: 60, left: 470, right: 1050 }, edge: "top" },
      // The greeting card, top left: 140 down, but only 260 in from the left of a wide, short stage.
      { rect: { top: 10, bottom: 140, left: 10, right: 260 }, edge: "top" },
      // The legend, along the bottom left: wide, so it stays a bottom control.
      { rect: { top: 400, bottom: 440, left: 10, right: 740 }, edge: "bottom" },
    ]);
    expect(insets).toEqual({ top: 60, right: 0, bottom: 100, left: 260 });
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
  const box = (cx: number, cy: number, r = 30) => ({ left: cx - r, right: cx + r, top: cy - r, bottom: cy + r });
  const overlaps = (a: { left: number; top: number; right: number; bottom: number }, b: { left: number; top: number; right: number; bottom: number }) =>
    a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

  it("puts each name over its group, centred on it", () => {
    const placed = placeGroupLabels({
      candidates: [
        { key: "september", box: box(200, 400), width: 120, height: 26 },
        { key: "october", box: box(500, 400), width: 100, height: 26 },
        { key: "november", box: box(800, 400), width: 140, height: 26 },
      ],
      area,
      gap: 8,
    });
    expect(placed).toEqual([
      { key: "september", left: 140, top: 336 },
      { key: "october", left: 450, top: 336 },
      { key: "november", left: 730, top: 336 },
    ]);
  });

  it("moves a name under its group when the one over it is taken, and never onto a dot or another name", () => {
    // Two groups close together: both names can't sit over them.
    const candidates = [
      { key: "big", box: box(450, 400), width: 160, height: 26 },
      { key: "small", box: box(560, 400), width: 160, height: 26 },
    ];
    const placed = placeGroupLabels({ candidates, area, gap: 8 });
    expect(placed).toHaveLength(2);
    expect(placed[0]).toEqual({ key: "big", left: 370, top: 336 });
    expect(placed[1]).toEqual({ key: "small", left: 480, top: 438 });
    const rects = placed.map((p) => ({ left: p.left, top: p.top, right: p.left + 160, bottom: p.top + 26 }));
    for (const r of rects) for (const c of candidates) expect(overlaps(r, c.box)).toBe(false);
    expect(overlaps(rects[0], rects[1])).toBe(false);
  });

  it("keeps labels inside the clear part of the stage", () => {
    const placed = placeGroupLabels({ candidates: [{ key: "top", box: box(500, 60), width: 120, height: 26 }], area: { ...area, top: 76 }, gap: 8 });
    // No room over it under the bar, so it goes under the group instead.
    expect(placed).toEqual([{ key: "top", left: 440, top: 98 }]);
  });

  it("leaves out a name with no room anywhere", () => {
    const placed = placeGroupLabels({ candidates: [{ key: "tight", box: box(100, 100, 60), width: 120, height: 26 }], area: { left: 30, right: 170, top: 30, bottom: 170 }, gap: 8 });
    expect(placed).toEqual([]);
  });
});
