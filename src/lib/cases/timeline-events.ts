import { apiFetch } from "@/lib/api/fetch";
import type { CaseDocument, IntakeEvent } from "@/lib/types";
import { groupSameEvents, similarEventWording } from "@/lib/cases/dedupe-intake";

export interface EventLink { kind: "DOCUMENT" | "REFERENCE"; itemId: string }
export type DatePrecision = IntakeEvent["datePrecision"];
export interface TimelineFields {
  title: string;
  explanation: string | null;
  people: string[];
  date: string | null;
  datePrecision: DatePrecision;
  approximate: boolean;
  disputed: boolean;
  links: EventLink[];
}
export interface SavedEvent extends TimelineFields {
  id: string;
  revision: number;
  origin: "CLIENT" | "STORED" | "INTAKE";
  intakeItemId: string | null;
}
export type EventEditor = { id: string; fields: TimelineFields; revision?: number; intakeItemId?: string };
export const linkKey = (link: EventLink) => `${link.kind}/${link.itemId}`;
const path = (caseId: string) => `/api/client/cases/${encodeURIComponent(caseId)}/timeline-events`;
export const getTimeline = (caseId: string) => apiFetch<SavedEvent[]>(path(caseId));
/** The timeline's query entry, shared by the Overview tab and the graph's item panel. */
export const timelineEventsKey = (userId: string | undefined, caseId: string) => ["case-timeline-events", userId, caseId] as const;
export function saveEvent(caseId: string, editor: EventEditor, fields: TimelineFields) {
  const { id, revision, intakeItemId } = editor;
  // A stored row also has server-managed identity and provenance; only send editable fields.
  const { title, explanation, people, date, datePrecision, approximate, disputed, links } = fields;
  const body = { title, explanation, people, date, datePrecision, approximate, disputed, links };
  if (revision !== undefined) return apiFetch<SavedEvent>(`${path(caseId)}/${encodeURIComponent(id)}`, {
    method: "PATCH", body: JSON.stringify({ ...body, revision }),
  });
  return apiFetch<SavedEvent>(path(caseId), { method: "POST", body: JSON.stringify({ ...body, id, intakeItemId }) });
}

export function initialFields(event?: IntakeEvent, documents: CaseDocument[] = []): TimelineFields {
  const available = new Set(documents.map(d => d.id));
  const ids = new Set(event?.sources.flatMap(s => s.kind === "DOCUMENT" && s.documentId && available.has(s.documentId) ? [s.documentId] : []));
  const precision = event?.datePrecision ?? "UNKNOWN";
  const length = { DAY: 10, MONTH: 7, YEAR: 4, UNKNOWN: 0 }[precision];
  return { title: event?.text ?? "", explanation: null, people: [], date: event?.date?.slice(0, length) || null,
    datePrecision: event?.date ? event.datePrecision : "UNKNOWN", approximate: false, disputed: false,
    links: [...ids].map(itemId => ({ kind: "DOCUMENT", itemId })),
  };
}

const DATE_LENGTH = { DAY: 10, MONTH: 7, YEAR: 4, UNKNOWN: 0 } as const;
/** A saved event that came from a suggestion still covers it after a later read rewords the event
 * (and so gives it a new ID): same date, overlapping words. */
const covers = (event: SavedEvent, item: IntakeEvent) => event.origin === "INTAKE" && Boolean(event.date) &&
  event.datePrecision === item.datePrecision && item.date?.slice(0, DATE_LENGTH[item.datePrecision]) === event.date &&
  similarEventWording(event.title, item.text);

/** Suggestions to show: each event once, however many times it was worded (ilovelawyer-api#916), and
 * none that a saved event already covers. Saving one wording hides its twins too. Generated IDs derive
 * from text. Reordered suggestions retain their mapping only when unambiguous. */
export function intakeSuggestions(generated: IntakeEvent[], saved: SavedEvent[]) {
  const counts = new Map<string, number>();
  for (const item of generated) counts.set(item.id, (counts.get(item.id) ?? 0) + 1);
  const unique = (item: IntakeEvent) => Boolean(item.id) && counts.get(item.id) === 1;
  const adopted = new Set(saved.map(s => s.intakeItemId));
  // A saved event whose suggestion is still listed is matched by ID (and its twins by their sources).
  const reworded = saved.filter(s => s.intakeItemId && !counts.has(s.intakeItemId));
  return groupSameEvents(generated).flatMap(({ event, members }) => {
    if (members.some(m => unique(m) && adopted.has(m.id))) return [];
    if (reworded.some(s => members.some(m => covers(s, m)))) return [];
    return [{ item: event, unique: unique(event) }];
  });
}
