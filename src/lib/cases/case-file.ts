import { msg } from "@/lib/i18n/msg";
import type { Case, IntakeFormFields, IntakePerson } from "@/lib/types";
import { collapseSameEntities } from "./entity-names";
import type { QuestionDetail, QuestionsState } from "./questions";

// "Your case" beside the questions and evidence (components/steps/case-rail.tsx): each detail the
// case needs, as what the client said, filling in as they answer.

/** The details in the order a case file reads, each with the client's own name for it. */
const DETAILS: readonly { detail: QuestionDetail; label: string }[] = [
  { detail: "otherSide", label: msg("The other side") },
  { detail: "relationship", label: msg("Relationship") },
  { detail: "terms", label: msg("Terms and amounts") },
  { detail: "reasonGiven", label: msg("Reason given") },
  { detail: "status", label: msg("Where things stand") },
  { detail: "place", label: msg("Where") },
  { detail: "witnesses", label: msg("Witnesses") },
  { detail: "goal", label: msg("What you want") },
];

export interface CaseFileRow {
  detail: QuestionDetail;
  label: string;
  /** What the client said (or the story already told us); null while asked or skipped. */
  value: string | null;
  state: "filled" | "asking" | "skipped";
}

/** A question's detail, from its id: the detail's own, or "<detail>.followUp". */
function detailOf(id: string): string {
  return id.split(".")[0] ?? id;
}

export function isOpponent(person: { role: string; kind?: IntakePerson["kind"] }): boolean {
  return person.kind ? person.kind === "opponent" : /^(?:the )?(?:opposing party|opponent|other side)$/i.test(person.role);
}

function fromStory(detail: QuestionDetail, f: IntakeFormFields): string {
  switch (detail) {
    case "otherSide":
      // One name per party, even when the chat and a contract spell the company differently.
      return collapseSameEntities(f.opponents ?? f.parties.filter(isOpponent)).map((p) => p.name).join(", ");
    case "place":
      return f.venue ?? "";
    case "witnesses":
      return collapseSameEntities(f.witnesses).map((p) => p.name).join(", ");
    case "terms":
      return (f.roleAndTerms ?? []).map((i) => i.text).join(" · ");
    case "relationship":
      return (f.relationship ?? []).map((i) => i.text).join(" · ");
    case "reasonGiven":
      return (f.reasonGiven ?? []).map((i) => i.text).join(" · ");
    case "status":
      return (f.currentStatus ?? []).map((i) => i.text).join(" · ");
    case "goal":
      return (f.clientGoals ?? []).map((i) => i.text).join(" · ");
    default:
      return "";
  }
}

/** An amount written as a currency sign and bare digits ("₩3000000") with its thousands separated
 * ("₩3,000,000"). Only after a sign, so years and other numbers are left alone. */
export function withSeparators(text: string, locale?: string): string {
  return text.replace(/([₩₱£$€])\s?(\d{4,})(?![\d.,])/g, (_, sign: string, digits: string) => sign + new Intl.NumberFormat(locale).format(Number(digits)));
}

/**
 * The case file's rows: a detail shows once there's something to say about it. The answers come
 * first (a detail and its follow-up joined, in the client's words), then what the story already
 * told us; the question being asked now shows as asking, one skipped as skipped. Details nobody has
 * mentioned yet aren't listed: the questions are the way to them.
 */
export function caseFileOf(questions: Pick<QuestionsState, "history" | "current" | "correctedDetails"> | null | undefined, fields: IntakeFormFields | null | undefined,
  casePlace?: Pick<Case, "where" | "ukJurisdiction" | "outsideUk">, ukRegion = true): CaseFileRow[] {
  const rows: CaseFileRow[] = [];
  for (const { detail, label } of DETAILS) {
    const asked = (questions?.history ?? []).filter((h) => detailOf(h.id) === detail);
    const corrected = questions?.correctedDetails?.[detail];
    const regionOnly = detail === "place" && ukRegion && !!corrected && corrected === casePlace?.ukJurisdiction && !casePlace.outsideUk;
    const said = corrected === undefined
      ? asked.filter((h) => !h.skipped).map((h) => {
        if (h.value !== undefined) return h.value?.trim();
        if (detail === "place" || (detail === "otherSide" && fields?.opponents !== undefined)) return null;
        return h.answer?.trim();
      }).filter(Boolean)
      : corrected && !regionOnly ? [corrected] : [];
    if (said.length) {
      rows.push({ detail, label, value: withSeparators(said.join(" · "), "en"), state: "filled" });
      continue;
    }
    if (detail === "place" && (corrected === undefined || regionOnly)) {
      const region = ukRegion ? casePlace?.ukJurisdiction : null;
      const storyTown = fields?.incidentTown;
      const town = casePlace?.where?.trim() || (region && storyTown?.ukJurisdiction !== region ? null : storyTown?.text);
      const value = ukRegion && casePlace?.outsideUk ? "Outside the UK" : [town, region].filter(Boolean).join(", ");
      if (value) {
        rows.push({ detail, label, value, state: "filled" });
        continue;
      }
    }
    const story = fields && corrected === undefined ? fromStory(detail, fields).trim() : "";
    if (story) {
      rows.push({ detail, label, value: withSeparators(story, "en"), state: "filled" });
    } else if (questions?.current && detailOf(questions.current.id) === detail) {
      rows.push({ detail, label, value: null, state: "asking" });
    } else if (asked.some((h) => h.skipped)) {
      rows.push({ detail, label, value: null, state: "skipped" });
    }
  }
  return rows;
}
