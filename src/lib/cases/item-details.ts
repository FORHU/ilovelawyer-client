import type { EntityType } from "../documents/graph";
import type { CaseDocument } from "../types";
import type { CaseMapItem } from "./case-map";
import { noteStatusOf, type EvidenceSource, type EvidenceSuggestion } from "./evidence";
import type { SavedEvent } from "./timeline-events";

// What an item's side panel says about it, built only from what the client already has: a document's
// note (drafted by the AI once it's read, then the client's own) and the names graphify found in it,
// a missing item's evidence suggestion, a date's timeline event. Nothing here calls the AI.

/** The kinds of name a document's key facts show, in this order. */
const FACT_ORDER: EntityType[] = ["AMOUNT", "DATE", "PERSON", "ORGANIZATION", "ADDRESS", "LAW_OR_CLAUSE"];
const MAX_FACTS = 6;

/** A fact's label is translated where it's drawn: an entity type, or WHERE for where to find a missing item. */
export type ItemFact = { label: EntityType; value: string } | { label: "WHERE"; value: EvidenceSource };

export interface ItemDetails {
  summary: string | null;
  /** A document still being read, or its note still being drafted. */
  reading: boolean;
  facts: ItemFact[];
  /** The documents a date is linked to on the timeline. */
  linkedDocumentIds: string[];
}

export function keyFacts(entities: { type: EntityType; name: string }[]): { label: EntityType; value: string }[] {
  const seen = new Set<string>();
  const facts: { label: EntityType; value: string }[] = [];
  for (const type of FACT_ORDER) {
    for (const e of entities) {
      if (e.type !== type) continue;
      const value = e.name.trim();
      const key = value.toLowerCase();
      if (!value || seen.has(key)) continue;
      seen.add(key);
      facts.push({ label: type, value });
      if (facts.length === MAX_FACTS) return facts;
    }
  }
  return facts;
}

export function itemDetails(
  item: CaseMapItem,
  from: {
    document?: CaseDocument;
    entities?: { type: EntityType; name: string }[];
    /** The missing item's suggestion: the one whose id is the map id without "missing:". */
    suggestion?: EvidenceSuggestion;
    /** The date's timeline event: the one whose id is the map id without "date:". */
    event?: SavedEvent;
    /** Now, in ms: a read document whose note hasn't come this long after its upload has none, and stops
     * showing as being read. Without it, a document with no note yet counts as still being drafted. */
    at?: number;
  },
): ItemDetails {
  if (item.kind === "missing") {
    const s = from.suggestion;
    return { summary: s?.why || item.quote, reading: false, facts: s ? [{ label: "WHERE", value: s.source }] : [], linkedDocumentIds: [] };
  }
  if (item.kind === "date") {
    const e = from.event;
    const linked = (e?.links ?? []).filter((l) => l.kind === "DOCUMENT").map((l) => l.itemId);
    return { summary: e?.explanation || item.quote, reading: false, facts: [], linkedDocumentIds: linked };
  }
  const status = from.document ? noteStatusOf(from.document, { at: from.at }) : null;
  return {
    summary: from.document?.note || null,
    reading: status === "reading" || status === "drafting",
    facts: keyFacts(from.entities ?? []),
    linkedDocumentIds: [],
  };
}

/** When a document has no note: the facts a plain sentence can be built from (its first date, its amounts,
 * the people and organisations it names), or null when there's nothing to say. The words are the panel's. */
export function plainFacts(facts: readonly ItemFact[]): { date: string | null; amounts: string[]; names: string[] } | null {
  const values = (label: EntityType) => facts.filter((f) => f.label === label).map((f) => f.value as string);
  const date = values("DATE")[0] ?? null;
  const amounts = values("AMOUNT").slice(0, 2);
  const names = [...values("PERSON"), ...values("ORGANIZATION")].slice(0, 3);
  return date || amounts.length || names.length ? { date, amounts, names } : null;
}

/** The id of a map item in its own list: a suggestion's for "missing:…", a timeline event's for "date:…". */
export const sourceIdOf = (mapId: string): string => mapId.slice(mapId.indexOf(":") + 1);
