import { expect, it } from "vitest";
import { useWizard } from "@/lib/wizard-store";
import { newCaseFromDraft } from "@/lib/cases/new-case";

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
