import type { CaseIntake, IntakePerson, IntakeSource } from "@/lib/types";

/** Legal-form words and marks that don't make a company a different company. Matched as whole
 * words after punctuation is gone, so "Co., Ltd." and "co ltd" both reduce to nothing. */
const LEGAL_FORMS = new Set([
  "co", "company", "ltd", "limited", "inc", "incorporated", "corp", "corporation", "llc", "plc", "llp", "lp", "gmbh", "ag", "sa", "bv", "pty",
  "주식회사", "유한회사", "유한책임회사", "합자회사", "합명회사",
]);
// Korean marks that sit right against the name: (주) ㈜ (유) ㈲ — remove them before splitting.
const KOREAN_MARKS = /\(\s*(?:주|유|합)\s*\)|[㈜㈲㈾]/gu;

/** A name with the parts that vary between documents taken out, for comparing only (never shown):
 * case, accents/width, punctuation, spacing, and a trailing or leading legal form. "Hanbit
 * Logistics Co., Ltd.", "(주)Hanbit Logistics" and "hanbit logistics" all give "hanbit logistics". */
export function normaliseEntityName(name: string): string {
  const words = name
    .normalize("NFKC")
    .toLowerCase()
    .replace(KOREAN_MARKS, " ")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  const kept = words.filter((w) => !LEGAL_FORMS.has(w));
  // A name made only of legal-form words ("Limited") stays as written rather than becoming "".
  return (kept.length > 0 ? kept : words).join(" ");
}

/** Whether two people entries are the same person or company: same normalised name, and not a
 * client on one side and an opponent on the other. */
export function isSameEntity(a: IntakePerson, b: IntakePerson): boolean {
  const na = normaliseEntityName(a.name);
  if (!na || na !== normaliseEntityName(b.name)) return false;
  const ka = a.kind ?? "unknown";
  const kb = b.kind ?? "unknown";
  return ka === kb || ka === "unknown" || kb === "unknown" || ka === "other" || kb === "other";
}

const sourceKey = (s: IntakeSource) => `${s.kind}|${s.messageId ?? ""}|${s.documentId ?? ""}|${s.page ?? ""}`;

/** The fuller of two names: the one with the legal form written out ("… Co., Ltd.") wins, else the
 * longer one. */
function fullerName(a: string, b: string): string {
  return b.trim().length > a.trim().length ? b : a;
}

/** One row per person or company. The fuller name is kept, the distinct roles are joined, and
 * every source is kept. Order follows the first time each one appears. */
export function collapseSameEntities(people: IntakePerson[]): IntakePerson[] {
  const kept: IntakePerson[] = [];
  for (const p of people) {
    const twin = kept.find((k) => isSameEntity(k, p));
    if (!twin) {
      kept.push({ ...p, sources: [...p.sources] });
      continue;
    }
    twin.name = fullerName(twin.name, p.name);
    const roles = [twin.role, p.role].map((r) => r.trim()).filter(Boolean);
    const distinct = roles.filter((r, i) => roles.findIndex((o) => o.toLowerCase() === r.toLowerCase()) === i);
    // One role that only adds to the other ("the employer" / "the employer named in the contract") stays as the longer one.
    const longest = distinct.reduce((best, r) => (r.length > best.length ? r : best), "");
    twin.role = distinct.length > 1 && distinct.every((r) => longest.toLowerCase().includes(r.toLowerCase())) ? longest : distinct.join("; ");
    if (twin.kind === undefined || twin.kind === "unknown" || twin.kind === "other") twin.kind = p.kind ?? twin.kind;
    const seen = new Set(twin.sources.map(sourceKey));
    for (const s of p.sources) if (!seen.has(sourceKey(s))) twin.sources.push(s);
  }
  return kept;
}

/** The intake's people, and the case draft's parties, opponents and witnesses, with each person
 * or company listed once. */
export function withoutDuplicateEntities(intake: CaseIntake): CaseIntake {
  return {
    ...intake,
    people: collapseSameEntities(intake.people),
    formFields: {
      ...intake.formFields,
      parties: collapseSameEntities(intake.formFields.parties),
      witnesses: collapseSameEntities(intake.formFields.witnesses),
      ...(intake.formFields.opponents ? { opponents: collapseSameEntities(intake.formFields.opponents) } : {}),
    },
  };
}
