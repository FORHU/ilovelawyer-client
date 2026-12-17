import type { CaseIntake, IntakeItem, IntakeSource } from "@/lib/types";

/** Words that change the meaning of a sentence even though they're tiny — "paid" vs "not paid". */
const NEGATIONS = new Set(["not", "no", "never", "without", "cannot", "cant", "didnt", "dont", "wasnt", "isnt", "wont"]);
/** Filler that differs between two wordings of the same fact ("says that" / "says"). */
const FILLER = new Set(["that", "the", "a", "an"]);

/** Two items count as the same fact when their words overlap at least this much (Dice score: one
 * changed word in a sentence of 13 words or more still counts, in a shorter sentence it doesn't). */
export const NEAR_DUPLICATE_THRESHOLD = 0.92;

function words(text: string): string[] {
  return text
    .normalize("NFC")
    .toLowerCase()
    .replace(/['’]/g, "")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

const hasDigit = (w: string) => /\p{N}/u.test(w);

function sameSet(a: Set<string>, b: Set<string>): boolean {
  return a.size === b.size && [...a].every((w) => b.has(w));
}

/** Whether two sentences say the same thing, give or take a word or two. A different number, date
 * or amount, or a negation on only one side, always means they're different facts. */
export function isNearDuplicate(a: string, b: string, threshold = NEAR_DUPLICATE_THRESHOLD): boolean {
  const wa = words(a);
  const wb = words(b);
  if (wa.length === 0 || wb.length === 0) return false;

  const numbers = (ws: string[]) => new Set(ws.filter(hasDigit));
  if (!sameSet(numbers(wa), numbers(wb))) return false;
  const negations = (ws: string[]) => new Set(ws.filter((w) => NEGATIONS.has(w)));
  if (!sameSet(negations(wa), negations(wb))) return false;

  const sa = new Set(wa.filter((w) => !FILLER.has(w)));
  const sb = new Set(wb.filter((w) => !FILLER.has(w)));
  let shared = 0;
  for (const w of sa) if (sb.has(w)) shared++;
  return (2 * shared) / (sa.size + sb.size) >= threshold;
}

const sourceKey = (s: IntakeSource) => `${s.kind}|${s.messageId ?? ""}|${s.documentId ?? ""}|${s.page ?? ""}`;

/** Several wordings of one fact become one row: the first wording stays, and every source from the
 * rest is added to it, so no citation is lost. `alsoSame` adds a rule that must hold too (a
 * timeline event also needs the same date). Order is kept. */
export function collapseNearDuplicates<T extends IntakeItem>(items: T[], alsoSame: (a: T, b: T) => boolean = () => true): T[] {
  const kept: T[] = [];
  for (const item of items) {
    const twin = kept.find((k) => alsoSame(k, item) && (k.text === item.text || isNearDuplicate(k.text, item.text)));
    if (!twin) {
      kept.push({ ...item, sources: [...item.sources] });
      continue;
    }
    const seen = new Set(twin.sources.map(sourceKey));
    for (const s of item.sources) if (!seen.has(sourceKey(s))) twin.sources.push(s);
  }
  return kept;
}

/** The intake lists as the Overview should show them: facts, timeline, goals, concerns, questions
 * and deadlines with near-duplicates folded together. */
export function withoutNearDuplicates(intake: CaseIntake): CaseIntake {
  return {
    ...intake,
    facts: collapseNearDuplicates(intake.facts),
    timeline: collapseNearDuplicates(intake.timeline, (a, b) => a.date === b.date && a.datePrecision === b.datePrecision),
    goals: collapseNearDuplicates(intake.goals),
    concerns: collapseNearDuplicates(intake.concerns),
    questionsForLawyer: collapseNearDuplicates(intake.questionsForLawyer),
    deadlines: collapseNearDuplicates(intake.deadlines, (a, b) => a.date === b.date),
  };
}
