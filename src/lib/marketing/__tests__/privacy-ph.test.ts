import { describe, expect, it } from "vitest";
import type { LegalSection } from "../copy";
import { PRIVACY_PH } from "../privacy-ph";

const text = (sections: LegalSection[]) => sections.flatMap((s) => [s.title, ...s.blocks.flat()]).join("\n");

describe("the Philippine privacy notice", () => {
  const all = text(PRIVACY_PH.sections);

  it("names none of the UK's law or regulator", () => {
    expect(all).not.toMatch(/\bICO\b|UK GDPR|Information Commissioner/);
  });

  it("is made under the Data Privacy Act", () => {
    expect(all).toMatch(/Data Privacy Act|RA 10173/);
  });
});
