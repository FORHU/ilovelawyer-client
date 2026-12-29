import type { ClientBudget } from "@/lib/cases/budget";
import { currentLang, tr, type Lang } from "@/lib/i18n/translate";
import { msg } from "@/lib/i18n/msg";

/** A kind of problem a case can be about ("Type of issue"). Admins manage the list
 * (GET /api/client/case-areas, lib/cases/case-areas.ts); a case has one or more, by code, and
 * lawyer matching uses them later. */
export interface CaseArea {
  code: string;
  name: string;
}

/** An area's name in the page's language. A KR area's name holds both, "부동산·임대차 (Real Estate and
 * Leases)", since the API keeps one name per area: the Korean part in Korean, the part in brackets in
 * English. Any other name is shown as it is. */
export function areaName(name: string, lang: Lang = currentLang()): string {
  const both = /^(.*[^\x00-\x7F].*?)\s*\(([\x20-\x7E]+)\)$/.exec(name.trim());
  if (!both) return name;
  return (lang === "ko" ? both[1] : both[2]).trim();
}

/** "Employment, Consumer" */
export function areasLabel(areas: CaseArea[]) {
  return areas.map((a) => areaName(a.name)).join(", ");
}

/** The three UK legal systems. A lawyer is qualified in one or more of them. */
export type UkJurisdiction = "England and Wales" | "Scotland" | "Northern Ireland";
export const UK_JURISDICTIONS: UkJurisdiction[] = ["England and Wales", "Scotland", "Northern Ireland"];
/** What "Which part of the UK?" offers: one of the three. "Outside the UK" isn't offered any more
 * (there are no lawyers outside the UK to take the case), and the API refuses it. */
export type CaseRegion = UkJurisdiction;

/** A region kept from before (a saved draft, the wizard's session copy) as one the form can still
 * show: "OUTSIDE_UK" from when it was offered, or anything else, is "" so the client picks again. */
export function pickableRegion(value: unknown): CaseRegion | "" {
  return UK_JURISDICTIONS.find((r) => r === value) ?? "";
}

/** Where a case is: one of the three, or "" when nobody has said yet. A case started from the first
 * message begins that way (#973), and so does an older case marked outside the UK: the client is
 * asked to pick one of the three. */
export function caseRegion(c: Pick<Case, "ukJurisdiction" | "outsideUk">): CaseRegion | "" {
  return c.ukJurisdiction ?? "";
}

/** "Scotland", "Not set", or "Outside the UK" on an older case marked that way. */
export function regionLabel(c: Pick<Case, "ukJurisdiction" | "outsideUk">) {
  return c.ukJurisdiction ?? (c.outsideUk ? tr("Outside the UK") : tr("Not set"));
}

/** Where a case is, for its header: the part of the UK, or off the UK site the region the client
 * gave, before the town; "Not set" when nothing is known (#928). */
export function placeLabel(c: Pick<Case, "ukJurisdiction" | "outsideUk" | "where" | "region">) {
  return c.ukJurisdiction ?? (c.region || c.where || regionLabel(c));
}

/** Who is on the other side, for the case list: the people entered on the case, or else the ones
 * its overview names (#928). Empty when neither has anyone. */
export function otherPartyNames(c: Pick<Case, "others" | "otherSide">): string[] {
  return c.others.length > 0 ? c.others.map((o) => o.name) : (c.otherSide ?? []);
}

/** What to send the API to put a case in `region` (POST or PATCH /api/client/cases). outsideUk is
 * always false: it clears the mark from an older case marked outside the UK. */
export function regionFields(region: CaseRegion): { ukJurisdiction: UkJurisdiction; outsideUk: false } {
  return { ukJurisdiction: region, outsideUk: false };
}

export type Side = "CLAIMANT" | "RESPONDENT" | "";

export type PartyRole = "Opposing party" | "Witness" | "Other";
// Stored as the English words; shown through t(role).
export const PARTY_ROLES: PartyRole[] = [msg("Opposing party") as PartyRole, msg("Witness") as PartyRole, msg("Other") as PartyRole];

export interface OtherParty {
  id: string;
  name: string;
  role: PartyRole;
}

/** READY once the AI can read it. */
export type DocumentStatus = "PENDING" | "READY" | "FAILED";

/** CW/#159's relabeled sync vocabulary for evidence uploads, at the ilovelawyer-api boundary.
 * Assumed field name and values — ilovelawyer-api's #159 work wasn't landed yet when this was
 * written; adjust once its actual shape is confirmed. Falls back to `status` when absent. */
export type DocumentSyncStatus = "uploading" | "processing" | "done" | "failed";

/** #193: why a FAILED document couldn't be read. Null on older APIs or a document that never failed. */
export type DocumentFailureReason = "CORRUPTED" | "UNSUPPORTED" | "PROCESSING_FAILED";

export interface CaseDocument {
  category?: string | null;
  /** The folder it's in (shared with the lawyer app); null = the case's top level. */
  folderId?: string | null;
  /** The folder's name; null at the top level. */
  folderName?: string | null;
  documentType?: string | null;
  evidenceSuggestionId?: string | null;
  evidenceSource?: "FILE" | "GMAIL" | null;
  id: string;
  name: string;
  status: DocumentStatus;
  failureReason?: DocumentFailureReason | null;
  /** Bytes. Null when the upload didn't say. */
  size: number | null;
  uploadedAt: string;
  /** Same as uploadedAt; the API keeps it for older apps. */
  createdAt: string;
  /** #159: the relabeled uploading/processing/done/failed status, once ilovelawyer-api exposes
   * it. Assumed field name. Absent on an API that doesn't send it yet — fall back to `status`. */
  syncStatus?: DocumentSyncStatus;
  /** The evidence step's note on it (ilovelawyer-api Document.clientNote): drafted by the AI once it's
   * read, until the client writes their own. */
  note?: string | null;
  /** Who wrote the note: null before one has been drafted; "AI" with no note means the AI had nothing
   * to say. */
  noteBy?: "AI" | "CLIENT" | null;
  noteReview?: import("./cases/evidence-note-review").NoteReview;
}

/** #159: one open CaseMissingEvidence row (GET /api/client/cases/:id/missing-evidence) — "need a
 * bank statement", "need the termination letter". NOT the same thing as IntakeGap/CaseIntake.missing
 * (the #157 readiness checklist: jurisdiction, other side, etc.) — an earlier version of this file
 * conflated the two, since this route didn't exist yet when it was written. */
export interface MissingEvidenceItem {
  id: string;
  label: string;
  detail: string | null;
  severity: "CRITICAL" | "MODERATE" | "MINOR";
  suggestedSource: string | null;
  /** Set once a document has been uploaded as this gap's answer (an explicit client action at
   * upload time, not an AI guess) — the id of that CaseDocument. */
  filledByDocumentId: string | null;
  filledAt: string | null;
}

/** GET /api/client/cases/:id/missing-evidence. */
export interface MissingEvidenceResponse {
  gaps: MissingEvidenceItem[];
  /** CW's pick of which unfilled gap is most worth the client's next upload, and how to phrase
   * asking for it — null when there are no unfilled gaps or CW had nothing confident to suggest. */
  suggestion: { gapId: string; message: string } | null;
}

/** A case as the API returns it (GET /api/client/cases/:id). */
export interface Case {
  id: string;
  title: string;
  /** One or more, in the list's order. May include one an admin has since switched off. */
  areas: CaseArea[];
  /** Null when not known yet, or on an older case marked outside the UK (outsideUk). */
  ukJurisdiction: UkJurisdiction | null;
  /** True only on an older case, from when "outside the UK" could be picked (it no longer can).
   * False with no ukJurisdiction: not known yet. Absent from an API that predates it. */
  outsideUk?: boolean;
  where: string;
  /** Off the UK site, the region or province the client gave for the case ("Rizal", "경기도"),
   * apart from the town; read from their story (#928). Null or absent when not given. */
  region?: string | null;
  /** On the case list only: the other side the case's overview names, when nobody was entered
   * in `others` (#928). */
  otherSide?: string[];
  /** What happened and what the client wants (lib/cases/notes.ts). Empty when not given. */
  notes: string;
  side: "CLAIMANT" | "RESPONDENT" | null;
  others: OtherParty[];
  /** What the client can spend on a lawyer. Null: not set ("Not sure"). */
  budget: ClientBudget | null;
  documents: CaseDocument[];
  /** The lawyer chosen for it on Find a lawyer, before any request (#394). Null: none, or one no
   * longer listed. Absent from an API that predates it. */
  chosenLawyer?: { id: string; name: string; caseAreas: string[]; qualifiedJurisdictions: UkJurisdiction[] } | null;
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "ai";
  text: string;
  /** On the client's own messages: whether the AI's answer arrived. */
  replyStatus: "PENDING" | "DONE" | "FAILED" | "CANCELLED" | null;
  /** The case documents sent with the client's message, by id. Always empty on the AI's. Look
   * these up against the case's own `documents` list for the name/status to show — the message
   * list doesn't resolve them inline (see ilovelawyer-api's IntakeChatSvc.listMessages). */
  documentIds: string[];
  /** Playable audio: the client's own recording on a voice-originated message, or Polly's
   * synthesized reply on its answer. Null on an ordinary typed turn. */
  audioUrl?: string | null;
  createdAt: string;
  /** #158: 2-4 short tappable reply candidates for the client's next answer, on an AI message —
   * absent/empty when CW isn't confident enough to suggest any. Assumed field name; CW/#158's
   * payload wasn't landed yet when this was written. Only ever meaningful on the latest AI turn. */
  suggestions?: string[];
  /** Kept in the client's account and never added to the case (withOffCase). */
  offCase?: boolean;
  /** On an AI message: no reply could be written, so this is only the API's short note that the
   * client's message (and its files) was recorded (ilovelawyer-api #926). Shown as a muted line
   * under their message, never as a reply (isRecordedNote). */
  replyUnavailable?: boolean;
  /** On the client's message: why it, or a part of it, isn't on the case. They can add it (#927). */
  offCaseReason?: OffCaseReason;
  /** With "partial": the words left out, empty when only a file was. Missing from an API that can't
   * say or add them. */
  leftOut?: string;
}

/** It reads as a general question, they asked to keep it out, it wasn't clear, or only part went on. */
export type OffCaseReason = "general" | "private" | "unsure" | "partial";

/** GET messages' `accountMessages`: what was said in the chat but not added to the case. */
export interface AccountMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  /** On a reply: the client's message it answers. */
  replyToId?: string;
  /** Missing from an API older than this app; null on the reply to a message the client added themselves. */
  offCaseReason?: OffCaseReason | null;
  /** On the reply to a partly added message: what of the client's words was left out. */
  leftOut?: string;
  documentIds?: string[];
  suggestions?: string[];
  audioUrl?: string;
  createdAt: string;
  /** As on ChatMessage: only the note that the client's message was recorded. */
  replyUnavailable?: boolean;
}

/** POST /api/client/cases/:caseId/messages/:messageId/cancel (the Stop button). CANCELLED means this
 * Stop ended the answer; any other status means the answer had
 * already ended and nothing changed. */
export interface CancelMessageResponse {
  messageId: string;
  replyStatus: ChatMessage["replyStatus"];
  /** The partial answer that was kept, when anything had been written yet. */
  assistantMessageId?: string;
}

/** The Overview tab's content and status (GET /api/client/cases/:id/intake). Mirrors
 * ilovelawyer-api's src/types/client-intake.ts — change both together. Deliberately has no
 * points that help/hurt the case, no computed deadline, no outlook or win likelihood: this is an
 * intake record, not a case assessment (docs/adr/0018-client-app-is-intake-not-advice.md, in the
 * API repo). A deadline here is only ever one the client or a document actually stated. */
export type IntakeStatus = "EMPTY" | "RUNNING" | "READY" | "FAILED" | "STALE";

export type IntakeSourceKind = "CASE_DETAILS" | "CLIENT" | "DOCUMENT";

export interface IntakeSource {
  kind: IntakeSourceKind;
  /** Set for CLIENT: the chat message this came from. */
  messageId: string | null;
  /** Set for DOCUMENT: which file, and the page when known. */
  documentId: string | null;
  documentName: string | null;
  page: number | null;
}

export interface IntakeItem {
  id: string;
  /** For something the client said, their exact words: what the sources point to. */
  text: string;
  /** The same fact worded for the case file. Absent on older files. */
  display?: string;
  sources: IntakeSource[];
}

export interface IntakeEvent extends IntakeItem {
  date: string | null;
  datePrecision: "DAY" | "MONTH" | "YEAR" | "UNKNOWN";
}

export interface IntakePerson extends IntakeItem {
  kind?: "client" | "opponent" | "witness" | "other" | "unknown";
  name: string;
  /** How they're involved, e.g. "the employer", "a witness". */
  role: string;
}

/** A deadline, hearing date or time limit exactly as stated — never computed. */
export interface IntakeDeadline extends IntakeItem {
  date: string | null;
}

export interface IntakeGap {
  id: string;
  question: string;
  why: string;
}

/** Two or more sources disagreeing on a fact, date or detail. */
export interface IntakeConflict {
  id: string;
  description: string;
  sources: IntakeSource[];
}

export interface IntakeCompleteness {
  criteria: { key: string; label: string; met: boolean }[];
  ready: boolean;
}

/** #157's named field groups, matching the ticket's own case-draft screenshot. Not a second AI
 * call — parties/typeOfAction/venue are the case-creation form's own data; the rest are
 * CaseIntake's own people/timeline/goals/relationship/roleAndTerms/reasonGiven, split out and
 * relabeled. relationship/roleAndTerms/reasonGiven read naturally across practice areas (a
 * tenancy's "tenant and landlord" / "rent and term" reads just as well as an employment case's
 * "employee and employer" / "job title and salary") — see ilovelawyer-api's
 * client-intake-extract.ts (deriveFormFields), which this mirrors. */
export interface IntakeFormFields {
  opponents?: IntakePerson[];
  incidentTown?: (IntakeItem & { ukJurisdiction?: UkJurisdiction | null }) | null;
  parties: IntakePerson[];
  witnesses: IntakePerson[];
  /** The case's own area names, e.g. "Employment" — set at case creation. */
  typeOfAction: string[];
  /** Jurisdiction or town, set at case creation; null when not chosen yet. */
  venue: string | null;
  timeline: IntakeEvent[];
  clientGoals: IntakeItem[];
  /** The nature of the relationship the claim arises from (employment, tenancy, contract, ...). */
  relationship: IntakeItem[];
  /** The client's role/position and the financial or contractual terms involved. */
  roleAndTerms: IntakeItem[];
  /** The reason the OTHER side gave for the disputed action, as stated — never inferred. */
  reasonGiven: IntakeItem[];
  currentStatus?: IntakeItem[];
  missing: ("parties" | "witnesses" | "typeOfAction" | "venue" | "timeline" | "clientGoals" | "relationship" | "roleAndTerms" | "reasonGiven")[];
}

export interface CaseIntake {
  basics?: IntakeCompleteness["criteria"];
  generatedAt: string | null;
  status: IntakeStatus;
  /** KR: the text isn't fully in the app's language yet. PENDING while the API translates it, FAILED when
   * that didn't work this time; lines without a translation come as they were written. */
  translation?: "PENDING" | "FAILED";
  /** `budgetReached`: the case has used its AI budget, so the API refuses Update (402) and starts no
   * automatic re-read. Absent from an API older than client#443. */
  updates: { allowed: boolean; leftToday: number; budgetReached?: boolean };
  /** AI-written, neutral — always shown labelled as an AI summary, never as settled fact. */
  summary: string | null;
  people: IntakePerson[];
  timeline: IntakeEvent[];
  facts: IntakeItem[];
  goals: IntakeItem[];
  concerns: IntakeItem[];
  questionsForLawyer: IntakeItem[];
  deadlines: IntakeDeadline[];
  missing: IntakeGap[];
  conflicts: IntakeConflict[];
  /** "Here's your story so far": at most five lines, facts first, deadlines last. */
  storySoFar: IntakeStoryLine[];
  /** From Lawyer Readiness when that check is enabled; null when it's off or hasn't run. */
  completeness: IntakeCompleteness | null;
  formFields: IntakeFormFields;
}

/** One line of "Here's your story so far": what the client told us, said back to them. `text` may
 * mark its key detail with **bold**; render only that, never as HTML. A DEADLINE line is a date the
 * client or a document stated, never one worked out. */
export interface IntakeStoryLine {
  id: string;
  kind: "FACT" | "DEADLINE";
  text: string;
  sources: IntakeSource[];
}

export function sideLabel(side: Side | null) {
  return side === "CLAIMANT"
    ? tr("Bringing the complaint")
    : side === "RESPONDENT"
      ? tr("Responding to one")
      : tr("Not set yet");
}
