import { describe, expect, it } from "vitest";
import type { DocumentGraph, GraphNodeAttributes } from "../../documents/graph";
import { applyMapFilters, documentsSignature, keepFresh, mapMarks, statusColor, withMapItems, type CaseMap, type CaseMapItem } from "../case-map";

const NOW = new Date("2026-12-16T09:00:00.000Z"); // a Wednesday

function item(id: string, over: Partial<CaseMapItem> = {}): CaseMapItem {
  const [kind, raw] = id.split(":") as [CaseMapItem["kind"], string];
  return {
    id,
    kind,
    title: raw,
    date: "2026-12-01T00:00:00.000Z",
    addedAt: "2026-12-01T00:00:00.000Z",
    status: "none",
    source: "upload",
    people: [],
    parts: 0,
    quote: null,
    documentId: kind === "doc" || kind === "photo" ? raw : null,
    ...over,
  };
}

const map = (items: CaseMapItem[], links: CaseMap["links"] = []): CaseMap => ({ items, links, graph: "ready", previousVisitAt: null });

function graphOf(keys: string[], edges: [string, string][] = []): DocumentGraph {
  const attributes = (name: string): GraphNodeAttributes => ({
    name,
    mimeType: "application/pdf",
    pageCount: 4,
    uploadedAt: "2026-12-01T00:00:00.000Z",
    degree: 1,
    community: "g1",
    pageRank: 0.7,
    entities: [],
  });
  return {
    options: { type: "undirected", multi: true, allowSelfLoops: false },
    attributes: { caseId: "c1", documentCount: keys.length, linkCount: edges.length, communities: [{ id: "g1", label: "Rent", size: keys.length }], build: { version: 1, finishedAt: "2026-12-15T00:00:00.000Z" } },
    nodes: keys.map((key) => ({ key, attributes: attributes(`${key}.pdf`) })),
    edges: edges.map(([source, target]) => ({
      key: `${source}-${target}`,
      source,
      target,
      attributes: { kind: "SIMILAR_CONTENT", weight: 0.6, confidence: 0.9, provenance: "x", reason: "", evidence: null },
    })),
  };
}

describe("case map on the graph", () => {
  it("every item becomes a node with its status; documents keep their graph details", () => {
    const out = withMapItems(graphOf(["a"]), map([item("doc:a", { status: "new" }), item("missing:m1", { status: "missing", title: "Receipt" }), item("date:t1", { status: "need" })]));
    expect(out.nodes.map((n) => n.key)).toEqual(["a", "missing:m1", "date:t1"]);
    expect(out.nodes[0].attributes).toMatchObject({ name: "a.pdf", pageRank: 0.7, community: "g1", item: { kind: "doc", status: "new" } });
    expect(out.nodes[1].attributes).toMatchObject({ name: "Receipt", pageCount: 0, community: null, item: { kind: "missing", status: "missing" } });
    expect(out.attributes.documentCount).toBe(3);
  });

  it("links become edges, only between nodes on the map", () => {
    const out = withMapItems(graphOf(["a", "b"], [["a", "b"]]), map([item("doc:a"), item("doc:b")]));
    expect(out.edges.map((e) => e.key)).toEqual(["a-b"]);
    const gone = withMapItems(graphOf(["a", "b"], [["a", "b"]]), map([item("doc:a")]));
    expect(gone.edges).toEqual([]);
  });

  it("a new upload the graph has but the map hasn't listed yet still draws", () => {
    const out = withMapItems(graphOf(["a", "b"], [["a", "b"]]), map([item("doc:a")]), new Set(["a", "b"]));
    expect(out.nodes.map((n) => n.key)).toEqual(["a", "b"]);
    expect(out.nodes[1].attributes.item).toBeUndefined();
    expect(out.edges.map((e) => e.key)).toEqual(["a-b"]);
    // A document no longer on the case stays off, whatever the graph still holds.
    expect(withMapItems(graphOf(["a", "b"]), map([item("doc:a")]), new Set(["a"])).nodes.map((n) => n.key)).toEqual(["a"]);
  });

  it("the case's documents change the signature only when one is added or removed", () => {
    expect(documentsSignature([{ id: "b" }, { id: "a" }])).toBe(documentsSignature([{ id: "a" }, { id: "b" }]));
    expect(documentsSignature([{ id: "a" }])).not.toBe(documentsSignature([{ id: "a" }, { id: "c" }]));
  });

  it("missing items and dates get no size from page rank", () => {
    const out = withMapItems(graphOf([]), map([item("missing:m1"), item("date:t1")]));
    expect(out.nodes.every((n) => n.attributes.pageRank === 0 && n.attributes.degree === 0)).toBe(true);
  });

  it("a document missing from the graph still draws, from the map alone", () => {
    const out = withMapItems(graphOf(["a"]), map([item("doc:a"), item("photo:p", { parts: 0 })]));
    expect(out.nodes.map((n) => n.key)).toEqual(["a", "p"]);
    expect(out.nodes[1].attributes).toMatchObject({ name: "p", mimeType: "image/*", item: { kind: "photo" } });
  });

  it("with no graph at all (graphify failing) the map's own links draw", () => {
    const out = withMapItems(null, map([item("doc:a"), item("doc:b")], [{ id: "l1", source: "doc:a", target: "doc:b", kind: "REFERENCES", weight: 0.4 }]));
    expect(out.nodes.map((n) => n.key)).toEqual(["a", "b"]);
    expect(out.edges).toMatchObject([{ key: "l1", source: "a", target: "b", attributes: { kind: "REFERENCES", weight: 0.4 } }]);
  });

  it("marks: new breathes, need rings, every status is kept by key", () => {
    const out = withMapItems(null, map([item("doc:a", { status: "new" }), item("date:t1", { status: "need" }), item("missing:m", { status: "missing" })]));
    const marks = mapMarks(out);
    expect([...marks.fresh]).toEqual(["a"]);
    expect([...marks.ring]).toEqual(["date:t1"]);
    expect(marks.statusOf.get("missing:m")).toBe("missing");
  });
});

describe("map filters", () => {
  const items = [
    item("date:soon", { status: "need", date: "2026-12-18T00:00:00.000Z" }),
    item("missing:m", { status: "missing", date: "2026-12-01T00:00:00.000Z" }),
    item("doc:week", { status: "new", date: "2026-12-14T08:00:00.000Z" }),
    item("doc:old", { status: "seen", date: "2026-11-02T08:00:00.000Z" }),
  ];
  const keys = (s: ReadonlySet<string>) => [...s].sort();

  it("nothing on dims nothing", () => {
    expect(applyMapFilters(items, { needsYou: false, today: false }, NOW, "UTC").size).toBe(0);
  });

  it("needs you dims everything not need or missing", () => {
    expect(keys(applyMapFilters(items, { needsYou: true, today: false }, NOW, "UTC"))).toEqual(["old", "week"]);
  });

  it("today keeps items dated this week", () => {
    expect(keys(applyMapFilters(items, { needsYou: false, today: true }, NOW, "UTC"))).toEqual(["missing:m", "old"]);
  });

  it("both together keep the overlap", () => {
    expect(keys(applyMapFilters(items, { needsYou: true, today: true }, NOW, "UTC"))).toEqual(["missing:m", "old", "week"]);
  });
});

describe("keeping this visit's new marks", () => {
  // The visit is stored once the map is drawn, so the next read calls those items seen or none.
  // They stay new until the page is left; need and missing still win.
  it("keeps keys marked new earlier while they are still on the map", () => {
    const later = mapMarks(withMapItems(null, map([item("doc:a", { status: "seen" }), item("doc:b"), item("missing:m", { status: "missing" })])));
    const kept = keepFresh(new Set(["a", "gone", "missing:m"]), later);
    expect([...kept.fresh].sort()).toEqual(["a"]);
    expect(kept.statusOf.get("a")).toBe("new");
    expect(kept.statusOf.get("b")).toBe("none");
    expect(kept.statusOf.get("missing:m")).toBe("missing");
  });

  it("adds what is new on the latest read", () => {
    const later = mapMarks(withMapItems(null, map([item("doc:a"), item("doc:c", { status: "new" })])));
    expect([...keepFresh(new Set(["a"]), later).fresh].sort()).toEqual(["a", "c"]);
  });
});

describe("status colours", () => {
  it("colours need gold, new in ink and seen grey, and leaves the rest to the group", () => {
    expect(statusColor("need", "#111", "#group")).toBe("#c48a00");
    expect(statusColor("new", "#111", "#group")).toBe("#111");
    expect(statusColor("seen", "#111", "#group")).toBe("#b5b4ad");
    expect(statusColor("none", "#111", "#group")).toBe("#group");
    expect(statusColor("none", "#111", "#group", "#grey")).toBe("#grey");
    expect(statusColor("missing", "#111", "#group", "#grey")).toBe("#grey");
    expect(statusColor(undefined, "#111", "#group", "#grey")).toBe("#group");
    expect(statusColor(undefined, "#111", "#group")).toBe("#group");
  });
});
