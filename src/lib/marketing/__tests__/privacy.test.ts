import { describe, expect, it } from "vitest";
import { TENANT_CODES } from "@/lib/tenant/client-tenant";
import type { LegalSection } from "../copy";
import { PRIVACY_NOTICES, PRIVACY_UK, privacyFor, reviewableVersion } from "../privacy";

const text = (sections: LegalSection[]) => sections.flatMap((s) => [s.title, ...s.blocks.flat()]).join("\n");

describe("/privacy picks each site's own notice", () => {
  it("only allows dismissal for the readable revision on this host", () => {
    const ph = privacyFor("PH", "en").version;
    expect(reviewableVersion("ph-client.ilovelawyer.com", "PH", "en", ph)).toBe(ph);
    expect(reviewableVersion("ilovelawyer.com", "UK", "en", PRIVACY_UK.version)).toBe(PRIVACY_UK.version);
    expect(reviewableVersion("ph-client.ilovelawyer.com", "UK", "en", ph)).toBeNull();
    expect(reviewableVersion("ph-client.ilovelawyer.com", "PH", "en", PRIVACY_UK.version)).toBeNull();
    expect(reviewableVersion("ph-client.ilovelawyer.com", "PH", "en", "newer")).toBeNull();
    expect(reviewableVersion("ph-client.ilovelawyer.com", "PH", "en")).toBeNull();
    expect(reviewableVersion("unknown.example", "UK", "en", PRIVACY_UK.version)).toBeNull();
    expect(reviewableVersion("kr-client.ilovelawyer.com", "KR", "ko", "preparing")).toBeNull();
  });

  it("has an entry for every site", () => {
    for (const site of TENANT_CODES) expect(PRIVACY_NOTICES).toHaveProperty(site);
  });

  it.each(["PH", "KR"] as const)("never shows the UK notice on %s, in any language", (site) => {
    for (const lang of ["en", "ko"] as const) {
      const page = privacyFor(site, lang);
      expect(page).not.toBe(PRIVACY_UK);
      expect(text(page.sections)).not.toMatch(/\bICO\b|UK GDPR|Information Commissioner/);
    }
  });

  it("shows no two sites the same notice", () => {
    const shown = TENANT_CODES.map((site) => privacyFor(site, "en"));
    const own = shown.filter((p) => p.version !== "preparing");
    expect(new Set(own).size).toBe(own.length);
  });

  it("keeps Korean interim information separate from a published notice and from other sites", () => {
    for (const lang of ["ko", "en"] as const) {
      const info = privacyFor("KR", lang);
      expect(info.version).toBe("preparing");
      expect(info.sections).toHaveLength(9);
      expect(text(info.sections)).toContain(lang === "ko" ? "30일" : "30-day");
      expect(text(info.sections)).toContain(lang === "ko" ? "14일" : "14 days");
      expect(privacyFor("UK", lang)).toBe(PRIVACY_UK);
      expect(privacyFor("PH", lang).sections).not.toEqual(info.sections);
    }
  });

  it("says 'being prepared' with no placeholders, in Korean on the Korean site", () => {
    for (const [site, lang] of [["KR", "ko"], ["KR", "en"], ["PH", "en"]] as const) {
      const page = privacyFor(site, lang);
      if (page.version !== "preparing") continue;
      expect(text(page.sections) + page.updated).not.toMatch(/\[[^\]]*\]/);
    }
    expect(privacyFor("KR", "ko").title).toBe("개인정보처리방침");
  });
});
