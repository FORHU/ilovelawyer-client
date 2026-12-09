import { msg } from "@/lib/i18n/msg";
import type { ClientRequestStatus } from "@/lib/lawyer-requests/api";

// Archiving and deleting a case on a site that archives before it deletes (KR, #1087): what the menus
// offer, and why archiving is refused. The API refuses the same (CASE_NOT_ARCHIVED,
// CASE_HAS_OPEN_REQUEST, CASE_HAS_ACTIVE_ENGAGEMENT), so this only says it sooner.

/** Why the case can't be archived: a request still waiting for a lawyer, or one a lawyer accepted. */
export type ArchiveBlock = "REQUEST_OPEN" | "LAWYER_ACCEPTED";

const ACCEPTED: readonly ClientRequestStatus[] = ["CONFIRMED", "ENGAGED"];
const CLOSED: readonly ClientRequestStatus[] = ["CLOSED", "EXPIRED", "WITHDRAWN"];

export function archiveBlockFor(request: { status: ClientRequestStatus } | null | undefined): ArchiveBlock | null {
  if (!request || CLOSED.includes(request.status)) return null;
  return ACCEPTED.includes(request.status) ? "LAWYER_ACCEPTED" : "REQUEST_OPEN";
}

/** The same, from a refused archive or delete (the request was made after the screen loaded). */
export function archiveBlockFromCode(code: string | undefined): ArchiveBlock | null {
  if (code === "CASE_HAS_OPEN_REQUEST") return "REQUEST_OPEN";
  if (code === "CASE_HAS_ACTIVE_ENGAGEMENT") return "LAWYER_ACCEPTED";
  return null;
}

export const ARCHIVE_BLOCK_TEXT: Record<ArchiveBlock, string> = {
  REQUEST_OPEN: msg("This case has a lawyer request that is still waiting for a lawyer, so it can't be archived. Withdraw the request in the Lawyer tab first."),
  LAWYER_ACCEPTED: msg("A lawyer has accepted this case, so it can't be archived. End the engagement in the Lawyer tab first."),
};

/** Whether the menu for a case offers Delete: on an archive-first site, only once it's archived. */
export const offersDelete = (archiveBeforeDelete: boolean, status: "ACTIVE" | "ARCHIVED") => !archiveBeforeDelete || status === "ARCHIVED";
