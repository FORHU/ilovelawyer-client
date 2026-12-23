import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { EvidenceBanner } from "../evidence-banner";

const { evidence } = vi.hoisted(() => ({ evidence: { data: null as { open: number } | null } }));
vi.mock("@/components/site/site-provider", () => ({ useSite: () => ({ storyIntake: "open" }) }));
vi.mock("@/lib/cases/questions", () => ({ useQuestionsStatusQuery: () => ({ data: { status: "DONE" } }) }));
vi.mock("@/lib/cases/evidence", () => ({ useEvidenceStatusQuery: () => ({ ...evidence, isPending: false, isError: false }) }));

const banner = (open: number | null, hasDocuments: boolean) => {
  evidence.data = open === null ? null : { open };
  return renderToString(createElement(EvidenceBanner, { caseId: "c1", hasDocuments }));
};

it("asks for proof only while the case has no documents", () => {
  expect(banner(null, false)).toContain("Add the proof that backs up your story.");
  expect(banner(null, true)).toBe("");
});

it("still offers the suggested documents to a case that has some", () => {
  expect(banner(2, true)).toContain("2 suggested documents to add.");
  expect(banner(0, true)).toBe("");
});
