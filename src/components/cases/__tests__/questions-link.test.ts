import { expect, it, vi } from "vitest";
import { redirect } from "next/navigation";
import QuestionsPage from "@/app/(app)/cases/[id]/questions/page";

vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

it("reopens the owned case conversation from a saved Questions link", async () => {
  await QuestionsPage({ params: Promise.resolve({ id: "case/legacy" }) });
  expect(redirect).toHaveBeenCalledWith("/cases/case%2Flegacy?tab=conversation");
});
