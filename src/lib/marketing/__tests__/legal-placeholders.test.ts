import { describe, expect, it } from "vitest";
import { getClientTerms } from "@/lib/auth/terms";
import { SITE_LANGS } from "@/lib/i18n/language";
import { TENANT_CODES } from "@/lib/tenant/client-tenant";
import { landingContentFor } from "../content";
import { refundsFor } from "../legal-pages";
import { PRIVACY_UK, privacyFor } from "../privacy";
import { siteLandingCopy } from "../site-landing";

/** Every string a page shows, however deep it sits (sections, blocks, "Last updated" lines). */
function strings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(strings);
  if (value && typeof value === "object") return Object.values(value).flatMap(strings);
  return [];
}

// Every site's legal pages as the site serves them, in each of its languages: KR since #182, UK and
// PH since #446. A [placeholder] on any of them fails CI, so it can't merge or go live.
const PAGES = TENANT_CODES.flatMap((site) =>
  SITE_LANGS[site].flatMap((lang) => [
    { site, page: "landing", lang, content: siteLandingCopy(site, lang) ?? landingContentFor(site, lang) },
    { site, page: "Terms", lang, content: getClientTerms(site, lang) },
    { site, page: "Privacy", lang, content: privacyFor(site, lang) },
    { site, page: "Refunds", lang, content: refundsFor(site, lang) },
  ]),
);

describe.each(PAGES)("the $site site's $page page in $lang", ({ content }) => {
  it("has no [placeholder] left, including a [date] in its Last updated line", () => {
    const left = strings(content).filter((s) => /\[[^\]]*\]/.test(s));
    expect(left).toEqual([]);
  });
});

it("covers every site's four legal pages in each of its languages", () => {
  const expected = TENANT_CODES.reduce((n, site) => n + SITE_LANGS[site].length * 4, 0);
  expect(PAGES).toHaveLength(expected);
  expect(new Set(PAGES.map((p) => p.site))).toEqual(new Set(TENANT_CODES));
});

it("still finds a placeholder wherever it sits", () => {
  const page = { title: "Refunds Policy", updated: "Last updated: [date]", sections: [{ title: "1", blocks: ["a", ["b [ADR scheme]"]] }] };
  expect(strings(page).filter((s) => /\[[^\]]*\]/.test(s))).toEqual(["Last updated: [date]", "b [ADR scheme]"]);
});

describe("the Korean site's Privacy page", () => {
  it("is never the UK template", () => {
    for (const lang of ["ko", "en"] as const) expect(privacyFor("KR", lang)).not.toBe(PRIVACY_UK);
  });

  it.todo("shows the Korean Privacy Policy, not 'being prepared' (CI-16)");
});
