import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/fetch";
import { ambiguousConsent, matchesSelection, scopedWording, staleConsent } from "../scoped-consent";
import type { ConsultationScope, LawyerRequestConsent, ScopeInput } from "../api";

const permissions = ["APPROVAL_CASE", "APPROVAL_SENSITIVE"].map((purpose) => ({ purpose, text: purpose }));
const capability = {mode: "SCOPED_V1" as const, consentVersion: "v2", sharingVersion: "approval", approvalPermissions: permissions};
const wording: LawyerRequestConsent = { workflow: "KR_DIRECT", version: "legacy", consentText: "request", referralDisclosure: "",
  sharing: {version: "request"}, permissions: ["CASE_AREA", "CONFLICT_NAMES", "REQUEST_SENSITIVE"].map((purpose) => ({purpose, text: purpose})),
  upfrontApproval: capability };
const selection: ScopeInput = { lawyerId: "recipient", summaryVersion: "summary-v1", sharedDocumentIds: ["A", "B"],
  shareConversation: false, consentVersion: "v2", sharingVersion: "approval" };
const scope: ConsultationScope = { scopeToken: "opaque", expiresAt: "2030-01-01T00:00:00Z", summary: "Summary",
  documents: [{id: "B", name: "B"}, {id: "A", name: "A"}], shareConversation: false, lawyer: {id: "recipient", name: "Lawyer"} };

describe("scoped review", () => {
  it("uses separate opaque versions for each stage only with complete capability", () => {
    expect(scopedWording(wording)).toMatchObject({requestVersion: "request", sharingVersion: "approval", consentVersion: "v2"});
    expect(scopedWording({...wording, workflow: "DIRECT"})).toBeUndefined();
    expect(scopedWording({...wording, upfrontApproval: undefined})).toBeUndefined();
    expect(scopedWording({...wording, sharing: undefined})).toBeUndefined();
    expect(scopedWording({...wording, permissions: wording.permissions!.slice(1)})).toBeUndefined();
    expect(scopedWording({...wording, upfrontApproval: {...capability, approvalPermissions: permissions.slice(0, 1)}})).toBeUndefined();
  });
  it("requires the displayed recipient, conversation and exact file set including an explicit empty set", () => {
    expect(matchesSelection(scope, selection)).toBe(true);
    expect(matchesSelection({...scope, documents: []}, {...selection, sharedDocumentIds: []})).toBe(true);
    expect(matchesSelection({...scope, documents: [scope.documents[0], scope.documents[0]]}, selection)).toBe(false);
    expect(matchesSelection(scope, {...selection, lawyerId: "another"})).toBe(false);
    expect(matchesSelection(scope, {...selection, shareConversation: true})).toBe(false);
    expect(matchesSelection({...scope, scopeToken: ""}, selection)).toBe(false);
  });
  it("distinguishes a rejected scope from an uncertain commit", () => {
    for (const code of ["SUMMARY_CHANGED", "CONSULTATION_SCOPE_STALE", "CONSENT_VERSION_STALE"]) {
      const error = new ApiError("stale", 409, code);
      expect(staleConsent(error)).toBe(true);
      expect(ambiguousConsent(error)).toBe(false);
    }
    for (const error of [new ApiError("lost", 0), new ApiError("upstream", 502), new SyntaxError("incomplete JSON")]) {
      expect(ambiguousConsent(error)).toBe(true);
    }
  });
});
