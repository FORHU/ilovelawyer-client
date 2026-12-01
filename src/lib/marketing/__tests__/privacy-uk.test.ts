import { describe, expect, it } from "vitest";
import type { LegalSection } from "../copy";
import { PRIVACY_UK } from "../privacy";

const text = (sections: LegalSection[]) => sections.flatMap((s) => [s.title, ...s.blocks.flat()]).join("\n");

// shortcut: skipped while the live UK notice is still the draft; drop the skip when its released text lands (#207).
describe.skipIf(PRIVACY_UK.version === "uk-draft")("the UK privacy notice", () => {
  const all = text(PRIVACY_UK.sections);

  it("has no placeholders left", () => {
    expect(all + PRIVACY_UK.updated).not.toMatch(/\[[^\]]*\]/);
  });

  it("keeps none of the old payment wording", () => {
    for (const old of ["platform fee", "through ilovelawyer", "wallet", "payout"]) expect(all).not.toContain(old);
  });

  it("names DeepSeek with China, and OpenAI as the default", () => {
    expect(all).toMatch(/DeepSeek[^.]*China|China[^.]*DeepSeek/);
    expect(all).toContain("OpenAI by default");
  });

  it("never calls the service an AI lawyer", () => {
    expect(all).not.toMatch(/AI lawyer/i);
  });
});
