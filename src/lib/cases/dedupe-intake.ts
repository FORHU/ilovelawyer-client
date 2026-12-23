import type { CaseIntake, IntakeEvent, IntakeItem, IntakeSource } from "@/lib/types";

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

/** Words that tell two events apart no better than any other sentence would. */
const EVENT_FILLER = new Set([
  "a", "an", "the", "to", "of", "in", "on", "at", "by", "from", "for", "with", "and", "or", "but", "that", "this", "these", "those",
  "was", "were", "is", "are", "be", "been", "being", "it", "its", "they", "them", "their", "he", "him", "his", "she", "her", "would", "will",
  "has", "had", "have", "as", "into", "about", "after", "before", "then", "also", "client", "clients", "us", "we", "our", "you", "your",
  // Filipino (Taglish) particles and pronouns, which PH files can be written in.
  "ang", "ng", "mga", "sa", "si", "ni", "kay", "na", "ay", "at", "o", "ko", "ako", "akin", "niya", "siya", "kanya", "nila", "sila", "kanila",
  "namin", "kami", "natin", "tayo", "mo", "ikaw", "ka", "kliyente", "noong", "nang", "para", "mula", "hanggang", "ito", "iyon", "yung", "yun",
  "po", "din", "rin", "lang", "pa", "ba", "daw", "raw", "may", "kung", "dahil", "pero", "nung",
]);
/** A month name is part of the date, which is compared on its own. */
const MONTHS = new Set([
  "january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december",
  "jan", "feb", "mar", "apr", "jun", "jul", "aug", "sep", "sept", "oct", "nov", "dec",
  "enero", "pebrero", "marso", "abril", "mayo", "hunyo", "hulyo", "agosto", "setyembre", "oktubre", "nobyembre", "disyembre",
]);
/** Filipino negations, on top of NEGATIONS: "nagbayad" and "hindi nagbayad" are different events. */
const EVENT_NEGATIONS = new Set([...NEGATIONS, "hindi", "huwag", "wala"]);
const HANGUL = /\p{Script=Hangul}/u;

function eventWords(text: string): { words: Set<string>; negations: Set<string> } {
  const kept = new Set<string>(), negations = new Set<string>();
  for (const word of words(text)) {
    if (hasDigit(word) || MONTHS.has(word) || EVENT_FILLER.has(word)) continue;
    if (EVENT_NEGATIONS.has(word)) { negations.add(word); continue; }
    if (!HANGUL.test(word)) { kept.add(word); continue; }
    // Korean attaches particles and endings to the word, so compare two-syllable pieces instead.
    // "의뢰인" (the client) is in nearly every line, like "client" above.
    if (word.startsWith("의뢰인")) continue;
    for (let i = 0; i + 1 < word.length; i++) kept.add(word.slice(i, i + 2));
  }
  return { words: kept, negations };
}

/** Whether two wordings plausibly describe one event: at least half the words of the shorter one
 * also appear in the other, leaving out filler, dates and numbers. The API merges events by the same
 * rule (ilovelawyer-api#916). "joined the design agency" and "joined on 1 June 2023" share "joined";
 * "joined" and "signed a contract" share nothing. */
export function similarEventWording(a: string, b: string): boolean {
  const o = eventOverlap(a, b);
  return Boolean(o && o.shared > 0 && o.share >= 0.5);
}

/** The words two wordings share, and that count as a share of the shorter one's words. Null when
 * one negates what the other doesn't, or one has no words left. */
function eventOverlap(a: string, b: string): { shared: number; share: number } | null {
  const ta = eventWords(a), tb = eventWords(b);
  if (!sameSet(ta.negations, tb.negations) || !ta.words.size || !tb.words.size) return null;
  let shared = 0;
  for (const w of ta.words) if (tb.words.has(w)) shared++;
  return { shared, share: shared / Math.min(ta.words.size, tb.words.size) };
}

const citedPlace = (s: IntakeSource) => s.kind === "DOCUMENT" ? `D|${s.documentId ?? ""}|${s.page ?? ""}` : `${s.kind}|${s.messageId ?? ""}`;

/** One event shown twice: the same date, and either nearly the same words, or a message or document
 * page in common and overlapping words, or (when the client told it again in a later message) words
 * that mostly match: three quarters of the shorter one's, at least two unless the date is a full day.
 * Two different things on the same day (joined the company, signed a contract) don't share their
 * words, so they stay apart. */
export function sameTimelineEvent(a: IntakeEvent, b: IntakeEvent): boolean {
  if (a.date !== b.date || a.datePrecision !== b.datePrecision) return false;
  if (a.text === b.text || isNearDuplicate(a.text, b.text)) return true;
  const places = new Set(a.sources.map(citedPlace));
  if (b.sources.some((s) => places.has(citedPlace(s)))) return similarEventWording(a.text, b.text);
  const o = eventOverlap(a.text, b.text);
  return Boolean(o && o.share >= 0.75 && o.shared >= (a.date && a.datePrecision === "DAY" ? 1 : 2));
}

/** Timeline events grouped by sameTimelineEvent, in order. Each group's `event` is its first wording
 * with every member's sources; `members` are the rows as they came, so their ids stay known. */
export function groupSameEvents<T extends IntakeEvent>(events: T[]): { event: T; members: T[] }[] {
  const groups: { event: T; members: T[] }[] = [];
  for (const item of events) {
    const group = groups.find((g) => sameTimelineEvent(g.event, item));
    if (!group) {
      groups.push({ event: { ...item, sources: [...item.sources] }, members: [item] });
      continue;
    }
    group.members.push(item);
    const seen = new Set(group.event.sources.map(sourceKey));
    for (const s of item.sources) if (!seen.has(sourceKey(s))) group.event.sources.push(s);
  }
  return groups;
}

/** The intake lists as the Overview should show them: facts, timeline, goals, concerns, questions
 * and deadlines with near-duplicates folded together. */
export function withoutNearDuplicates(intake: CaseIntake): CaseIntake {
  return {
    ...intake,
    facts: collapseNearDuplicates(intake.facts),
    timeline: groupSameEvents(intake.timeline).map((g) => g.event),
    goals: collapseNearDuplicates(intake.goals),
    concerns: collapseNearDuplicates(intake.concerns),
    questionsForLawyer: collapseNearDuplicates(intake.questionsForLawyer),
    deadlines: collapseNearDuplicates(intake.deadlines, (a, b) => a.date === b.date),
  };
}
