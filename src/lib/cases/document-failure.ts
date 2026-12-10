import { msg } from "@/lib/i18n/msg";
import type { CaseDocument } from "@/lib/types";

/** Why a file couldn't be read, as a translation key: on the Documents tab (document-row.tsx) and in
 * the notice before a lawyer request (lib/lawyer-requests/excluded-documents.ts). */
export function failureMessage(d: Pick<CaseDocument, "failureReason">) {
  if (d.failureReason === "CORRUPTED") return msg("This file is corrupted and cannot be processed.");
  if (d.failureReason === "UNSUPPORTED") return msg("This file format is not supported.");
  return msg("We couldn't read this file. Try again, or upload a PDF or a clearer scan.");
}
