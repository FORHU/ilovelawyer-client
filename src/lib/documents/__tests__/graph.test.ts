import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/fetch";
import { translate, type T } from "@/lib/i18n/translate";
import { evidenceNames, isGraphDisabled, mergeEdges, type DocumentGraph, type LinkEvidence } from "../graph";
import { documentTypeLabel, groupLabel, linkReason, listNames } from "@/components/case/graph/labels";

const en: T = (key, vars) => translate("en", key, vars);
const ko: T = (key, vars) => translate("ko", key, vars);

function edge(key: string, source: string, target: string, kind: string, weight: number): DocumentGraph["edges"][number] {
  return { key, source, target, attributes: { kind, weight, confidence: weight, provenance: "EXTRACTED", reason: "", evidence: null } } as DocumentGraph["edges"][number];
}

const quote = (entity: string, documentId = "a"): LinkEvidence => ({ documentId, page: 1, quote: `about ${entity}`, entity });

describe("document graph", () => {
  it("draws several links between two documents as one line with every kind and the strongest weight", () => {
    const merged = mergeEdges([
      edge("1", "a", "b", "SHARES_ENTITY", 0.4),
      edge("2", "b", "a", "SAME_THREAD", 0.9),
      edge("3", "a", "b", "SHARES_ENTITY", 0.2),
      edge("4", "b", "c", "DUPLICATE", 1),
    ]);
    expect(merged).toHaveLength(2);
    expect(merged[0]).toEqual({ source: "a", target: "b", weight: 0.9, kinds: ["SHARES_ENTITY", "SAME_THREAD"], linkIds: ["1", "2", "3"] });
  });

  it("names each entity in a link's evidence once", () => {
    expect(evidenceNames([quote("Jane Doe"), quote("Jane Doe", "b"), quote("INV-4471")])).toEqual(["Jane Doe", "INV-4471"]);
    expect(evidenceNames(null)).toEqual([]);
  });

  it("hides the feature only when the API says the graph is off", () => {
    expect(isGraphDisabled(new ApiError("off", 404, "GRAPHIFY_DISABLED"))).toBe(true);
    expect(isGraphDisabled(new ApiError("down", 503, "GRAPHIFY_UNAVAILABLE"))).toBe(false);
    expect(isGraphDisabled(new Error("x"))).toBe(false);
  });
});

describe("graph wording", () => {
  it("composes the reason from the link's kind and the names in its quotes", () => {
    expect(linkReason(en, "SHARES_ENTITY", [quote("Jane Doe"), quote("Acme Ltd")])).toBe("Both mention Jane Doe, Acme Ltd");
    expect(linkReason(en, "REFERENCES", [quote("INV-4471")])).toBe("One refers to INV-4471, which the other is");
    expect(linkReason(en, "SHARES_ENTITY", null)).toBe("Mention the same things");
    expect(linkReason(en, "DUPLICATE", null)).toBe("Same or nearly the same text");
  });

  it("translates the reason", () => {
    expect(linkReason(ko, "SAME_THREAD", null)).toBe("같은 이메일 대화");
    expect(linkReason(ko, "SHARES_ENTITY", [quote("홍길동")])).toBe("둘 다 홍길동을(를) 언급함");
  });

  it("shortens a long list of names", () => {
    expect(listNames(en, ["A", "B", "C", "D", "E"])).toBe("A, B, C and 2 more");
  });

  it("labels a group without a name by its number, and a file by its type", () => {
    expect(groupLabel(en, null, 2)).toBe("Group 3");
    expect(groupLabel(en, "Tenancy", 0)).toBe("Tenancy");
    expect(documentTypeLabel(en, null, "scan.PDF")).toBe("PDF");
    expect(documentTypeLabel(en, "message/rfc822", "x")).toBe("Email");
  });
});
