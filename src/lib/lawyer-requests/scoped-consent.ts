import { ApiError } from "@/lib/api/fetch";
import type { ConsultationScope, LawyerRequestConsent, ScopeInput } from "./api";

export function scopedWording(wording?: LawyerRequestConsent) {
  const capability = wording?.upfrontApproval;
  if (wording?.workflow !== "KR_DIRECT" || !wording.sharing?.version || !wording.consentText ||
      capability?.mode !== "SCOPED_V1" || !capability.consentVersion || !capability.sharingVersion) return;
  const requests = wording.permissions;
  const approvals = capability.approvalPermissions;
  if (!Array.isArray(requests) || !Array.isArray(approvals) || approvals.length !== 2 ||
      ![...requests, ...approvals].every((p) => p?.purpose && p.text?.trim()) ||
      new Set([...requests, ...approvals].map((p) => p.purpose)).size !== requests.length + approvals.length ||
      !["CASE_AREA", "CONFLICT_NAMES", "REQUEST_SENSITIVE"].every((purpose) => requests.some((p) => p.purpose === purpose)) ||
      !["APPROVAL_CASE", "APPROVAL_SENSITIVE"].every((purpose) => approvals.some((p) => p.purpose === purpose))) return;
  return { ...capability, requests, requestVersion: wording.sharing.version, text: wording.consentText };
}

export function matchesSelection(scope: ConsultationScope, input: ScopeInput) {
  const ids = new Set(input.sharedDocumentIds);
  return !!scope?.scopeToken && Number.isFinite(Date.parse(scope.expiresAt)) &&
    scope.lawyer?.id === input.lawyerId && !!scope.lawyer.name && typeof scope.summary === "string" &&
    scope.shareConversation === input.shareConversation && Array.isArray(scope.documents) &&
    scope.documents.length === ids.size && scope.documents.every((d) => d && typeof d.name === "string" && ids.delete(d.id));
}

export function staleConsent(error: unknown) {
  return error instanceof ApiError && ["SUMMARY_CHANGED", "CONSULTATION_SCOPE_STALE", "CONSENT_VERSION_STALE"].includes(error.code ?? "");
}

export function ambiguousConsent(error: unknown) {
  return !(error instanceof ApiError) || error.status === 0 || error.status === 408 || error.status >= 500;
}
