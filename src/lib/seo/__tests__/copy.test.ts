import { describe, it, expect } from "vitest";
import { getClientTerms } from "@/lib/auth/terms";
import { SITE_LANGS } from "@/lib/i18n/language";
import type { Lang } from "@/lib/i18n/translate";
import { landingContentFor } from "@/lib/marketing/content";
import { refundsFor, termsSeo } from "@/lib/marketing/legal-pages";
import { privacyFor } from "@/lib/marketing/privacy";
import { siteLandingCopy } from "@/lib/marketing/site-landing";
import { TENANT_CODES, type TenantCode } from "@/lib/tenant/client-tenant";
import { indexablePaths, type PublicPath } from "../indexable";

// Every page a site lets search engines index (lib/seo/indexable.ts) must be ready for a search
// result: a title that isn't cut off, a description of a length Google shows whole, no two pages
// alike, and no placeholder left in what the page says. Turning a page on in indexable.ts before
// it's ready fails here.

interface PageCopy {
  title: string;
  description: string;
  /** Other text on the page that must not be a placeholder, e.g. its "Last updated" line. */
  text: string[];
}

function copyOf(site: TenantCode, lang: Lang, path: PublicPath): PageCopy {
  switch (path) {
    case "/": {
      const { title, description } = siteLandingCopy(site, lang)?.seo ?? landingContentFor(site, lang).meta;
      return { title, description, text: [] };
    }
    case "/terms":
      return { ...termsSeo(site, lang), text: [getClientTerms(site, lang).effectiveDate] };
    case "/privacy": {
      const page = privacyFor(site, lang);
      return { title: `${page.title} | ilovelawyer`, description: page.description, text: [page.updated] };
    }
    case "/refunds": {
      const page = refundsFor(site, lang);
      return { title: `${page.title} | ilovelawyer`, description: page.description, text: [page.updated] };
    }
  }
}

/** Characters Google shows of a description before cutting it off, by script: Korean takes about
 * twice the width of Latin. */
const DESCRIPTION_LENGTH: Record<Lang, [number, number]> = { en: [70, 160], ko: [40, 80] };
const MAX_TITLE = 60;
const PLACEHOLDER = /\[[^\]]*\]|\bTBC\b|\bTODO\b|lorem ipsum/i;

const pages = TENANT_CODES.flatMap((site) =>
  SITE_LANGS[site].flatMap((lang) => indexablePaths(site).map((path) => ({ site, lang, path, ...copyOf(site, lang, path) }))),
);

describe("indexed pages' search copy", () => {
  it("covers at least one page", () => {
    expect(pages.length).toBeGreaterThan(0);
  });

  it.each(pages)("$site $lang $path: title fits in a search result", ({ title }) => {
    expect(title.length).toBeLessThanOrEqual(MAX_TITLE);
  });

  it.each(pages)("$site $lang $path: description is shown whole", ({ lang, description }) => {
    const [min, max] = DESCRIPTION_LENGTH[lang];
    expect(description.length).toBeGreaterThanOrEqual(min);
    expect(description.length).toBeLessThanOrEqual(max);
  });

  it.each(pages)("$site $lang $path: has no placeholder left", ({ title, description, text }) => {
    for (const part of [title, description, ...text]) expect(part).not.toMatch(PLACEHOLDER);
  });

  it("gives every page of a site its own description", () => {
    for (const site of TENANT_CODES) {
      for (const lang of SITE_LANGS[site]) {
        const descriptions = pages.filter((p) => p.site === site && p.lang === lang).map((p) => p.description);
        expect(new Set(descriptions).size, `${site} ${lang}`).toBe(descriptions.length);
      }
    }
  });
});
