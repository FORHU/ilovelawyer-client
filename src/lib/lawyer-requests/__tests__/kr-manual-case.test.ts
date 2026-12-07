import { expect, it } from "vitest";
import { useWizard } from "@/lib/wizard-store";
import { newCaseFromDraft } from "@/lib/cases/new-case";
import { SITES } from "@/lib/tenant/sites";

it.each([["PH", "Quezon City"], ["KR", "수원시"]] as const)("preserves %s form facts from a resumed draft", (tenant, where) => {
  const site = SITES[tenant];
  const draft = { ...useWizard.getState(), region: "Scotland" as const, where, others: [{ id: "p", name: "Delta", role: "Opposing party" as const }] };
  expect(newCaseFromDraft(draft, tenant !== "KR", site.regionQuestion)).toMatchObject({
    where, ukJurisdiction: null, outsideUk: false, others: [{ name: "Delta", role: "Opposing party" }],
  });
});

it("skips the budget step in both directions for a Korean consultation", () => {
  const wizard = useWizard.getState();
  wizard.reset();
  wizard.set({ title: "Example", areas: ["civil"] });
  wizard.next(false, true);
  expect(useWizard.getState().step).toBe(2);
  wizard.next(false, true);
  expect(useWizard.getState().step).toBe(4);
  wizard.back(true);
  expect(useWizard.getState().step).toBe(2);
  wizard.next(false);
  expect(useWizard.getState().step).toBe(3);
  expect(newCaseFromDraft(useWizard.getState(), false)).not.toHaveProperty("budget");
  expect(newCaseFromDraft(useWizard.getState())).toHaveProperty("budget");
});
