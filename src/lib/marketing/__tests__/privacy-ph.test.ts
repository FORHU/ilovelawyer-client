import { describe, expect, it } from "vitest";
import type { LegalSection } from "../copy";
import { PRIVACY_PH } from "../privacy-ph";

const text = (sections: LegalSection[]) => sections.flatMap((s) => [s.title, ...s.blocks.flat()]).join("\n");

// Runs once the PH text is in privacy-ph.ts; until then PH shows "being prepared" (privacy.test.ts).
describe.skipIf(!PRIVACY_PH)("the Philippine privacy notice", () => {
  const notice = PRIVACY_PH!;
  const all = text(notice?.sections ?? []);

  it("has no placeholders left", () => {
    expect(all + notice.updated).not.toMatch(/\[[^\]]*\]/);
  });

  it("names none of the UK's law or regulator", () => {
    expect(all).not.toMatch(/\bICO\b|UK GDPR|Information Commissioner/);
  });

  it("is made under the Data Privacy Act", () => {
    expect(all).toMatch(/Data Privacy Act|RA 10173/);
  });
});
