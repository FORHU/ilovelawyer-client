import { NOT_AVAILABLE_TEXT } from "@/components/case/get-lawyer-action";
import { useEligibilityQuery, type IneligibleReason } from "@/lib/lawyer-requests/api";
import { useT } from "@/components/site/language-provider";

/** Whether a case can be sent to a lawyer (GET /api/client/lawyer-requests/eligibility, the same
 * check as the case header's "Get a lawyer"), and why not: the API's `code`, and in words the
 * client can act on. */
export function useCaseAvailability(caseId: string | null): { canRequest: boolean; code: IneligibleReason | null; reason: string | null } {
  const t = useT();
  const { data } = useEligibilityQuery(caseId ?? "");
  if (!caseId || !data) return { canRequest: false, code: null, reason: null };
  if (data.eligible) return { canRequest: true, code: null, reason: null };
  const reason =
    data.reason === "REQUEST_ALREADY_OPEN"
      ? t("This case already has an open request. Withdraw it from the case’s Lawyer tab to send a new one.")
      : data.reason
        ? t(NOT_AVAILABLE_TEXT[data.reason])
        : null;
  return { canRequest: false, code: data.reason, reason };
}
