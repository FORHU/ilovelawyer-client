import { describe, expect, it } from "vitest";
import type { DocumentGraph, EntityType, GraphNodeAttributes, LinkKind } from "../graph";
import { defaultViewOptions, entityKey, entityTypesIn, kindsIn, searchMatches, toCanvasGraph, type GraphViewOptions } from "../graph-view";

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
});
