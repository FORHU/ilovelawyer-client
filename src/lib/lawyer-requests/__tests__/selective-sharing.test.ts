import { expect, it, vi } from "vitest";
import { apiFetch } from "@/lib/api/fetch";
import { createLawyerRequest, getConsent } from "../api";

vi.mock("@/lib/api/fetch", () => ({ apiFetch: vi.fn() }));

it("requests the selective consent text and sends an explicit empty file selection and private conversation", async () => {
  const fetch = vi.mocked(apiFetch);
  fetch.mockResolvedValue({ lawyers: [] });
  await getConsent(true, true);
  expect(fetch).toHaveBeenCalledWith("/api/client/lawyer-requests/consent?direct=true&selective=true");
  const input = { caseId: "case", lawyerId: "lawyer", note: "", consentAccepted: true as const, consentVersion: "scope", summaryVersion: "shown", sharedDocumentIds: [], shareConversation: false, conflictNames: ["Example"] };
  await createLawyerRequest(input);
  expect(fetch).toHaveBeenLastCalledWith("/api/client/lawyer-requests", {method: "POST", body: JSON.stringify(input)});
});