import { describe, expect, it } from "vitest";
import { COMPANY, CREDIT_EXPIRY, legalSectionId, REFUNDS_SECTIONS, SUPPORT_EMAIL, type LegalSection } from "../copy";
import { refundsFor } from "../legal-pages";
import { REFUNDS_PH, REFUNDS_SECTIONS_PH } from "../refunds-ph";

const text = (sections: LegalSection[]) => sections.flatMap((s) => [s.title, ...s.blocks.flat()]).join("\n");

// #446: the Philippine site served the UK policy, with a solicitor, the Consumer Rights Act 2015 and
// the Legal Ombudsman.
describe("the Philippine site's Refunds Policy", () => {
  const all = text(REFUNDS_SECTIONS_PH) + REFUNDS_PH.description;

  it("is the Philippine page, never the UK one", () => {
    expect(refundsFor("PH", "en").sections).toBe(REFUNDS_SECTIONS_PH);
    expect(refundsFor("PH", "en").sections).not.toBe(REFUNDS_SECTIONS);
  });

  it("keeps none of the UK's law, solicitors or complaints bodies", () => {
    for (const uk of ["solicitor", "Consumer Rights Act", "Ombudsman", "Scotland", "Northern Ireland", "England", "UK", "£", "chat credits"]) {
      expect(all, uk).not.toContain(uk);
    }
  });

  it("names Philippine consumer law and where to complain", () => {
    expect(all).toContain("Consumer Act of the Philippines (Republic Act No. 7394)");
    expect(all).toContain("Department of Trade and Industry (DTI)");
    expect(all).toContain("Integrated Bar of the Philippines");
  });

  it("says credits don't expire, in the same words as the UK page", () => {
    expect(CREDIT_EXPIRY).toBe("Credits don't expire.");
    expect(all).toContain(CREDIT_EXPIRY);
    expect(text(REFUNDS_SECTIONS)).toContain(CREDIT_EXPIRY);
  });

  it("names the operator and the contact", () => {
    for (const fact of [COMPANY.name, COMPANY.fileNo, COMPANY.representative, COMPANY.address, SUPPORT_EMAIL]) expect(all).toContain(fact);
  });

  it("gives every section a unique id", () => {
    const ids = REFUNDS_SECTIONS_PH.map((s, i) => legalSectionId(s.title, i));
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("the UK site's Refunds Policy", () => {
  const all = text(refundsFor("UK", "en").sections);

  it("sends complaints about a solicitor to the body for each part of the UK (#446)", () => {
    for (const body of ["Legal Ombudsman in England and Wales", "Scottish Legal Complaints Commission in Scotland", "Law Society of Northern Ireland in Northern Ireland"]) {
      expect(all).toContain(body);
    }
  });

  it("no longer speaks of an earlier payment collected by ilovelawyer", () => {
    expect(all).not.toContain("collected by ilovelawyer");
  });

  it("calls them AI credits, as the page does", () => {
    expect(refundsFor("UK", "en").description).toContain("AI credits");
    expect(refundsFor("UK", "en").description).not.toContain("chat credits");
  });
});
