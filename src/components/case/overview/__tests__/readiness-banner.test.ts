import { describe, expect, it } from "vitest";
import { updateControl } from "../readiness-banner";

// readiness-banner.tsx renders the component itself, which this repo has no rendering harness for
// (vitest.config.mts: unit tests only). Which control the stale overview shows is pulled out as
// updateControl so the #443 behaviour is still checked here.

const fresh = { allowed: true, leftToday: 5 };

describe("updateControl", () => {
  it("offers Update with today's count on a new PH case (#443)", () => {
    expect(updateControl({ aiOpen: true, unlimited: false, updates: fresh, pending: false }))
      .toEqual({ kind: "button", disabled: false, label: "update-count", leftToday: 5 });
  });

  it("says no updates are left only when today's count is used up", () => {
    expect(updateControl({ aiOpen: true, unlimited: false, updates: { allowed: true, leftToday: 0 }, pending: false }))
      .toEqual({ kind: "button", disabled: true, label: "none-left", leftToday: 0 });
  });

  it("disables Update while a run is going without saying the client ran out", () => {
    const control = updateControl({ aiOpen: true, unlimited: false, updates: { allowed: false, leftToday: 3 }, pending: false });
    expect(control).toMatchObject({ kind: "button", disabled: true, label: "update-count" });
  });

  it("shows Updating while the press is in flight", () => {
    expect(updateControl({ aiOpen: true, unlimited: false, updates: fresh, pending: true }))
      .toMatchObject({ disabled: true, label: "updating" });
  });

  it("has no count on KR, where updates aren't capped", () => {
    expect(updateControl({ aiOpen: true, unlimited: true, updates: { allowed: true, leftToday: 0 }, pending: false }))
      .toEqual({ kind: "button", disabled: false, label: "update", leftToday: 0 });
  });

  it("says the case's AI limit is used up, and disables Update, once the API reports the budget reached", () => {
    expect(updateControl({ aiOpen: true, unlimited: false, updates: { allowed: true, leftToday: 5, budgetReached: true }, pending: false }))
      .toEqual({ kind: "button", disabled: true, label: "budget-reached", leftToday: 5 });
  });

  it("ignores the budget on KR, which has none", () => {
    expect(updateControl({ aiOpen: true, unlimited: true, updates: { allowed: true, leftToday: 5, budgetReached: true }, pending: false }))
      .toMatchObject({ disabled: false, label: "update" });
  });

  it("offers no button on a site with no interview, and says the overview updates on its own", () => {
    expect(updateControl({ aiOpen: false, unlimited: false, updates: fresh, pending: false })).toEqual({ kind: "automatic" });
  });
});
