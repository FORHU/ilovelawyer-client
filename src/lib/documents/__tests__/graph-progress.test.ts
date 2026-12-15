import { describe, expect, it } from "vitest";
import { GRAPH_WAIT_LIMIT_MS, graphProgress, isGraphBuilding } from "../graph-progress";

const NOW = Date.parse("2026-12-09T10:00:00Z");
const recent = new Date(NOW - 60_000).toISOString();
const old = new Date(NOW - GRAPH_WAIT_LIMIT_MS - 60_000).toISOString();

const doc = (status: string, uploadedAt = recent) => ({ status, uploadedAt });
const graph = (nodes: number, built: boolean) => ({
  attributes: { caseId: "c", documentCount: nodes, linkCount: 0, communities: [], build: built ? { version: 1, finishedAt: recent } : null },
  nodes: Array.from({ length: nodes }, (_, i) => ({
    key: `d${i}`,
    attributes: { name: "", mimeType: null, pageCount: null, uploadedAt: recent, degree: 0, community: null, pageRank: 0, entities: [] },
  })),
});

describe("graphProgress", () => {
  it("is empty with no documents", () => {
    expect(graphProgress([], undefined, NOW).stage).toBe("empty");
  });

  it("is reading while any document is still being read", () => {
    const p = graphProgress([doc("READY"), doc("PENDING"), doc("PENDING")], graph(1, false), NOW);
    expect(p).toMatchObject({ stage: "reading", total: 3, read: 1, reading: 2, connected: 1 });
    expect(isGraphBuilding(p.stage)).toBe(true);
  });

  it("is connecting while read documents are missing from the graph", () => {
    expect(graphProgress([doc("READY"), doc("READY")], graph(1, false), NOW).stage).toBe("connecting");
  });

  it("is grouping once every document is in but the first build hasn't finished", () => {
    expect(graphProgress([doc("READY"), doc("READY")], graph(2, false), NOW).stage).toBe("grouping");
  });

  it("is done once built, and leaves unreadable documents out", () => {
    const p = graphProgress([doc("READY"), doc("READY"), doc("FAILED")], graph(2, true), NOW);
    expect(p).toMatchObject({ stage: "done", failed: 1, fraction: 1 });
  });

  it("stops waiting for documents graphify never takes in", () => {
    expect(graphProgress([doc("READY", old), doc("READY", old)], graph(1, true), NOW).stage).toBe("done");
  });

  it("moves the bar forward step by step", () => {
    const a = graphProgress([doc("PENDING"), doc("PENDING")], undefined, NOW).fraction;
    const b = graphProgress([doc("READY"), doc("PENDING")], undefined, NOW).fraction;
    const c = graphProgress([doc("READY"), doc("READY")], graph(2, false), NOW).fraction;
    expect(a).toBe(0);
    expect(b).toBeGreaterThan(a);
    expect(c).toBeGreaterThan(b);
    expect(c).toBeLessThan(1);
  });
});
