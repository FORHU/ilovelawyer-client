import { describe, expect, it } from "vitest";
import { SITES } from "@/lib/tenant/sites";
import { archiveBlockFor, archiveBlockFromCode, offersDelete } from "../removal";

describe("archiving and deleting a case (#1087)", () => {
  it("blocks archiving while a request is up for a lawyer, or a lawyer accepted it", () => {
    for (const status of ["REQUESTED", "ROUTED", "CLAIMED", "QUOTED"] as const) expect(archiveBlockFor({ status })).toBe("REQUEST_OPEN");
    for (const status of ["CONFIRMED", "ENGAGED"] as const) expect(archiveBlockFor({ status })).toBe("LAWYER_ACCEPTED");
    for (const status of ["CLOSED", "EXPIRED", "WITHDRAWN"] as const) expect(archiveBlockFor({ status })).toBeNull();
    expect(archiveBlockFor(null)).toBeNull();
    expect(archiveBlockFor(undefined)).toBeNull();
  });

  it("reads the same from the API's refusal", () => {
    expect(archiveBlockFromCode("CASE_HAS_OPEN_REQUEST")).toBe("REQUEST_OPEN");
    expect(archiveBlockFromCode("CASE_HAS_ACTIVE_ENGAGEMENT")).toBe("LAWYER_ACCEPTED");
    expect(archiveBlockFromCode("CASE_NOT_ARCHIVED")).toBeNull();
    expect(archiveBlockFromCode(undefined)).toBeNull();
  });

  it("offers Delete on an active case only where a case needn't be archived first", () => {
    expect(offersDelete(SITES.KR.archiveBeforeDelete, "ACTIVE")).toBe(false);
    expect(offersDelete(SITES.KR.archiveBeforeDelete, "ARCHIVED")).toBe(true);
    for (const site of [SITES.UK, SITES.PH]) {
      expect(offersDelete(site.archiveBeforeDelete, "ACTIVE")).toBe(true);
      expect(offersDelete(site.archiveBeforeDelete, "ARCHIVED")).toBe(true);
    }
  });

  it("lets KR and PH clients close their own account, and not UK ones", () => {
    expect(SITES.KR.selfServiceAccountClosure).toBe(true);
    expect(SITES.PH.selfServiceAccountClosure).toBe(true);
    expect(SITES.UK.selfServiceAccountClosure).toBe(false);
  });
});
