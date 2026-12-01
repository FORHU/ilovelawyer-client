import { describe, expect, it } from "vitest";
import { getClientTerms } from "@/lib/auth/terms";
import { landingContentFor } from "../content";
import { PRIVACY_UK, privacyFor } from "../privacy";
import { REFUNDS_KR, REFUNDS_SECTIONS_KO, REFUNDS_SECTIONS_KR_EN } from "../refunds-kr";

/** Every string a page shows, however deep it sits (sections, blocks, "Last updated" lines). */
function strings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(strings);
  if (value && typeof value === "object") return Object.values(value).flatMap(strings);
  return [];
}

// Each KR legal page as the site serves it, in both its languages (#182).
const PAGES = (["ko", "en"] as const).flatMap((lang) => [
  { page: "landing", lang, content: landingContentFor("KR", lang) },
  { page: "Terms", lang, content: getClientTerms("KR", lang) },
  { page: "Privacy", lang, content: privacyFor("KR", lang) },
  { page: "Refunds", lang, content: { ...REFUNDS_KR[lang], sections: lang === "ko" ? REFUNDS_SECTIONS_KO : REFUNDS_SECTIONS_KR_EN } },
]);

describe.each(PAGES)("the Korean site's $page page in $lang", ({ content }) => {
  it("has no [placeholder] left, including a [date] in its Last updated line", () => {
    const left = strings(content).filter((s) => /\[[^\]]*\]/.test(s));
    expect(left).toEqual([]);
  });
});

describe("the Korean site's Privacy page", () => {
  it("is never the UK template", () => {
    for (const lang of ["ko", "en"] as const) expect(privacyFor("KR", lang)).not.toBe(PRIVACY_UK);
  });

  it.todo("shows the Korean Privacy Policy, not 'being prepared' (CI-16)");
});
