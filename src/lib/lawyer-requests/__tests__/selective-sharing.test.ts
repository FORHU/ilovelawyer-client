import { expect, it, vi } from "vitest";
import { apiFetch } from "@/lib/api/fetch";
import { createLawyerRequest, getConsent, issueConsentScope } from "../api";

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

it("binds renewal wording and scope to the same request and recipient", async () => {
  const fetch = vi.mocked(apiFetch);
  await getConsent(true, true, "existing");
  expect(fetch).toHaveBeenLastCalledWith("/api/client/lawyer-requests/consent?direct=true&selective=true&requestId=existing");
  const input = { lawyerId: "recipient", requestId: "existing", summaryVersion: "summary",
    shareConversation: false, sharedDocumentIds: ["selected"], consentVersion: "wording", sharingVersion: "approval" };
  await issueConsentScope("case", input);
  expect(fetch).toHaveBeenLastCalledWith("/api/client/cases/case/consultation-consent-scope", {method: "POST", body: JSON.stringify(input)});
});

it("replays the exact scoped body and intent header after a lost response", async () => {
  const fetch = vi.mocked(apiFetch);
  fetch.mockClear().mockRejectedValueOnce(new Error("connection lost")).mockResolvedValueOnce({id: "request", lawyers: []});
  const input = { caseId: "case", lawyerId: "recipient", note: "", consentAccepted: true as const,
    consentVersion: "wording", summaryVersion: "summary", sharedDocumentIds: ["selected"], shareConversation: false,
    sharing: {version: "request-version", purposes: ["request"], names: []},
    approvalConsent: {sharingVersion: "approval-version", purposes: ["APPROVAL_CASE", "APPROVAL_SENSITIVE"], scopeToken: "opaque"} };
  await expect(createLawyerRequest(input, "intent")).rejects.toThrow();
  await expect(createLawyerRequest(input, "intent")).resolves.toMatchObject({id: "request"});
  expect(fetch.mock.calls[0]).toEqual(fetch.mock.calls[1]);
  expect(fetch.mock.calls[1][1]).toEqual({ method: "POST", body: JSON.stringify(input), headers: {"Idempotency-Key": "intent"} });
});
