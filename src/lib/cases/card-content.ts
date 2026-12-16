import { localTimeZone } from "../documents/graph-groups";
import type { CaseMapItem } from "./case-map";

// What a case map item's card says, worked out once so the cards only lay it out. The words are English
// keys; the card passes them through t().

export type CardTone = "plain" | "due" | "missing";
export type CardActionKind = "upload" | "confirmDate" | "open";

export interface CardAction {
  label: "Upload it" | "Confirm the date" | "Review it";
  kind: CardActionKind;
}

export interface CardContent {
  tone: CardTone;
  title: string;
  /** The item's date (a date's day, a document's upload), for the card to format; null when it has none. */
  date: string | null;
  /** Days from the viewer's today to a date still to come: 0 is today. Null for a past or missing date. */
  daysLeft: number | null;
  quote: string | null;
  action: CardAction | null;
}

const DAY_MS = 86_400_000;

/** The calendar day `date` falls on in `timeZone`, as midnight UTC of that day. */
function dayStart(date: Date, timeZone: string): number {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
  return Date.parse(`${day}T00:00:00Z`);
}

export function cardContent(item: CaseMapItem, now: Date, timeZone: string = localTimeZone()): CardContent {
  const tone: CardTone = item.kind === "missing" ? "missing" : item.status === "need" ? "due" : "plain";
  let daysLeft: number | null = null;
  if (item.kind === "date" && item.date && !Number.isNaN(Date.parse(item.date))) {
    // A date is a day, stored as midnight UTC: its own day, against the viewer's today.
    const left = Math.round((Date.parse(`${item.date.slice(0, 10)}T00:00:00Z`) - dayStart(now, timeZone)) / DAY_MS);
    daysLeft = left >= 0 ? left : null;
  }
  const action: CardAction | null =
    item.kind === "missing"
      ? { label: "Upload it", kind: "upload" }
      : item.kind === "date"
        ? item.source === "lawyer"
          ? { label: "Confirm the date", kind: "confirmDate" }
          : null
        : { label: "Review it", kind: "open" };
  return { tone, title: item.title, date: item.date, daysLeft, quote: item.quote, action };
}
