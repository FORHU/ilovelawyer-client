import { formatEventDate } from "@/lib/format";
import { tr, type T } from "@/lib/i18n/translate";
import type { CaseIntake, IntakeSource } from "@/lib/types";

/** Where in the Overview a document is cited, e.g. "Key fact · “loss of trust”". */
export interface Citation {
  /** Which Overview section it sits in, for a label. */
  section: string;
  label: string;
}

const SHORT = 48;
const short = (text: string) => (text.length > SHORT ? `${text.slice(0, SHORT - 1).trimEnd()}…` : text);

/** Every Overview item that cites each document (by its intake sources), keyed by document id.
 * One item that cites the same document twice still counts once. */
export function citationsByDocument(intake: CaseIntake | undefined, t: T = tr): Map<string, Citation[]> {
  const out = new Map<string, Citation[]>();
  if (!intake) return out;

  const add = (sources: IntakeSource[], section: string, label: string) => {
    const seen = new Set<string>();
    for (const s of sources) {
      if (s.kind !== "DOCUMENT" || !s.documentId || seen.has(s.documentId)) continue;
      seen.add(s.documentId);
      const list = out.get(s.documentId) ?? [];
      list.push({ section, label: `${section} · ${label}` });
      out.set(s.documentId, list);
    }
  };

  for (const p of intake.people) add(p.sources, t("Person"), p.name);
  for (const e of intake.timeline) add(e.sources, t("Timeline"), e.date ? formatEventDate(e.date, e.datePrecision) : short(e.text));
  for (const f of intake.facts) add(f.sources, t("Key fact"), `“${short(f.text)}”`);
  for (const g of intake.goals) add(g.sources, t("Goal"), short(g.text));
  for (const c of intake.concerns) add(c.sources, t("Worry"), short(c.text));
  for (const q of intake.questionsForLawyer) add(q.sources, t("Question"), short(q.text));
  for (const d of intake.deadlines) add(d.sources, t("Date"), short(d.text));
  for (const cf of intake.conflicts) add(cf.sources, t("Double-check"), short(cf.description));
  return out;
}
