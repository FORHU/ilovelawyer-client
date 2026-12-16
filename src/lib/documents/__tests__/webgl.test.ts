import { describe, expect, it } from "vitest";
import type { DocumentGraph } from "../graph";
import { canUseWebGL, fallbackSections } from "../webgl";

const canvasWith = (getContext: (id: string) => unknown) => () => ({ getContext });

describe("canUseWebGL", () => {
  it("returns true when webgl2 is available", () => {
    expect(canUseWebGL(canvasWith((id) => (id === "webgl2" ? {} : null)))).toBe(true);
  });

  it("falls back to webgl", () => {
    expect(canUseWebGL(canvasWith((id) => (id === "webgl" ? {} : null)))).toBe(true);
  });

  it("returns false when neither context exists", () => {
    expect(canUseWebGL(canvasWith(() => null))).toBe(false);
  });

  it("returns false when getContext throws", () => {
    expect(
      canUseWebGL(
        canvasWith(() => {
          throw new Error("blocked");
        }),
      ),
    ).toBe(false);
  });
});

function doc(key: string, name: string, pageRank: number): DocumentGraph["nodes"][number] {
  return {
    key,
    attributes: { name, mimeType: null, pageCount: 1, uploadedAt: "2026-12-01T09:00:00.000Z", degree: 1, community: null, pageRank, entities: [] },
  };
}

const graph = (nodes: DocumentGraph["nodes"]): DocumentGraph => ({
  options: { type: "undirected", multi: true, allowSelfLoops: false },
  attributes: { caseId: "c1", documentCount: nodes.length, linkCount: 0, communities: [], build: null },
  nodes,
  edges: [],
});

describe("fallbackSections", () => {
  it("lists every document in one section, the most important first, ties by name", () => {
    const g = graph([doc("a", "B.pdf", 0.2), doc("b", "A.pdf", 0.2), doc("c", "C.pdf", 0.9)]);
    expect(fallbackSections(g)).toEqual([{ key: "all", label: null, ids: ["c", "b", "a"] }]);
  });

  it("keeps the groups' order and skips empty ones", () => {
    const g = graph([doc("a", "A.pdf", 0.1), doc("b", "B.pdf", 0.9), doc("c", "C.pdf", 0.5)]);
    const groups = [
      { key: "g1", label: "Receipts", documentIds: ["a", "b"] },
      { key: "g2", label: "Empty", documentIds: [] },
      { key: "g3", label: "Letters", documentIds: ["c"] },
    ];
    expect(fallbackSections(g, groups)).toEqual([
      { key: "g1", label: "Receipts", ids: ["b", "a"] },
      { key: "g3", label: "Letters", ids: ["c"] },
    ]);
  });

  it("handles a one-document case", () => {
    expect(fallbackSections(graph([doc("a", "A.pdf", 1)]))).toEqual([{ key: "all", label: null, ids: ["a"] }]);
  });
});
