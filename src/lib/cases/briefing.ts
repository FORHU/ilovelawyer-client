import { localTimeZone } from "../documents/graph-groups";
import { cardContent } from "./card-content";
import { nodeKeyOf, type CaseMapItem } from "./case-map";

// Today's briefing on the Graph tab: a short tour of what needs the client, built from the case map by
// fixed rules (no AI). Dates due within a week come first, soonest first; then what's still missing,
// oldest first; then what's new, newest first. The component turns each step into words.

/** A date this many days away, or nearer, needs the client this week (as the API's NEED_WITHIN_DAYS). */
export const DUE_WITHIN_DAYS = 7;
export const BRIEFING_MAX_STEPS = 5;

export interface BriefingStep {
  /** The item's node on the canvas (nodeKeyOf): a document by its id, anything else by its map id. */
  itemId: string;
  kind: "due" | "missing" | "new";
  title: string;
  /** For a due date, the days left (0 is today); null otherwise. */
  days: number | null;
}

const time = (iso: string | null): number | null => {
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isNaN(t) ? null : t;
};

/** A date due from today to DUE_WITHIN_DAYS days out: its days left, else null. */
function dueIn(item: CaseMapItem, now: Date, timeZone: string): number | null {
  if (item.kind !== "date") return null;
  const left = cardContent(item, now, timeZone).daysLeft;
  return left != null && left <= DUE_WITHIN_DAYS ? left : null;
}

/** Oldest first, or newest first with `newest`; an item with no date added goes last either way. */
function byAdded(newest: boolean) {
  return (a: CaseMapItem, b: CaseMapItem) => {
    const ta = time(a.addedAt);
    const tb = time(b.addedAt);
    if (ta == null || tb == null) return ta == null ? (tb == null ? 0 : 1) : -1;
    return newest ? tb - ta : ta - tb;
  };
}

export function buildBriefing(items: readonly CaseMapItem[], now: Date, max: number = BRIEFING_MAX_STEPS, timeZone: string = localTimeZone()): BriefingStep[] {
  const due = items
    .map((item) => ({ item, days: dueIn(item, now, timeZone) }))
    .filter((d): d is { item: CaseMapItem; days: number } => d.days != null)
    .sort((a, b) => a.days - b.days)
    .map(({ item, days }): BriefingStep => ({ itemId: nodeKeyOf(item), kind: "due", title: item.title, days }));
  const missing = items
    .filter((item) => item.kind === "missing")
    .sort(byAdded(false))
    .map((item): BriefingStep => ({ itemId: nodeKeyOf(item), kind: "missing", title: item.title, days: null }));
  const fresh = items
    .filter((item) => item.status === "new" && item.kind !== "missing" && dueIn(item, now, timeZone) == null)
    .sort(byAdded(true))
    .map((item): BriefingStep => ({ itemId: nodeKeyOf(item), kind: "new", title: item.title, days: null }));
  return [...due, ...missing, ...fresh].slice(0, Math.max(0, max));
}

/** How many things need the client this week: dates due within a week and missing items. */
export function needsYouCount(items: readonly CaseMapItem[], now: Date, timeZone: string = localTimeZone()): number {
  return items.filter((item) => item.kind === "missing" || dueIn(item, now, timeZone) != null).length;
}

/** The greeting by the viewer's own clock: morning from 05:00, afternoon from 12:00, evening from 18:00. */
export function greetingPart(now: Date): "morning" | "afternoon" | "evening" {
  const hour = now.getHours();
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 18) return "afternoon";
  return "evening";
}
