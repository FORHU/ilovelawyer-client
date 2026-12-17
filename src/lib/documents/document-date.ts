// The day a document is about, for "By date": a letter's date, a receipt's, a payslip's month. The case
// timeline's date wins; else the latest date the document mentions that isn't after it was uploaded; else a
// date in its file name; else null (the caller falls back to the upload day).

const MONTHS: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5, jun: 6, june: 6,
  jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11,
  dec: 12, december: 12,
};
const MONTH_WORD = "\\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\b";
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

function day(year: number, month: number, date: number): string | null {
  if (year < 1900 || year > 2200 || month < 1 || month > 12 || date < 1 || date > 31) return null;
  const at = new Date(Date.UTC(year, month - 1, date));
  // 31 February and the like.
  if (at.getUTCMonth() !== month - 1) return null;
  return at.toISOString().slice(0, 10);
}

const monthOf = (word: string) => MONTHS[word.toLowerCase()] ?? MONTHS[word.toLowerCase().slice(0, 3)];

/**
 * A day in written text, as YYYY-MM-DD: "20 March 2026", "1 Mar 2025", "March 20, 2026", "2026-03-20",
 * "2026/03/20", "20/03/2026" (only when the day is over 12, so it can't be read the other way round), or a month
 * alone ("March 2026", the 1st). Null when there's no clear day.
 */
export function parseDay(text: string): string | null {
  const s = text.trim();
  let m = /(\d{4})[-./](\d{1,2})[-./](\d{1,2})/.exec(s);
  if (m) return day(+m[1], +m[2], +m[3]);
  m = new RegExp(`(\\d{1,2})(?:st|nd|rd|th)?(?:\\s+of)?[\\s\\-]+${MONTH_WORD}\\.?,?[\\s\\-]+(\\d{4})`, "i").exec(s);
  if (m) return day(+m[3], monthOf(m[2]), +m[1]);
  m = new RegExp(`${MONTH_WORD}\\.?[\\s\\-]+(\\d{1,2})(?:st|nd|rd|th)?,?[\\s\\-]+(\\d{4})`, "i").exec(s);
  if (m) return day(+m[3], monthOf(m[1]), +m[2]);
  m = /(\d{1,2})[/.](\d{1,2})[/.](\d{4})/.exec(s);
  if (m) {
    const [a, b] = [+m[1], +m[2]];
    if (a > 12 && b <= 12) return day(+m[3], b, a);
    if (b > 12 && a <= 12) return day(+m[3], a, b);
    return null;
  }
  m = new RegExp(`${MONTH_WORD}\\.?[\\s\\-]+(\\d{4})`, "i").exec(s);
  if (m) return day(+m[2], monthOf(m[1]), 1);
  return null;
}

/** A day in a file name: "rent-receipt-03-may-2025.pdf", "payslip_2025-04.pdf", "scan 20250312.jpg". */
export function dayInFileName(name: string): string | null {
  const base = name.replace(/\.[a-z0-9]{1,5}$/i, "").replace(/_/g, "-");
  const iso = parseDay(base);
  if (iso) return iso;
  const compact = /(?:^|\D)(\d{4})(\d{2})(\d{2})(?:\D|$)/.exec(base);
  if (compact) {
    const found = day(+compact[1], +compact[2], +compact[3]);
    if (found) return found;
  }
  const written = parseDay(base.replace(/-/g, " "));
  if (written) return written;
  const yearMonth = /(?:^|\D)(\d{4})-(\d{2})(?:\D|$)/.exec(base);
  return yearMonth ? day(+yearMonth[1], +yearMonth[2], 1) : null;
}

export interface DatedDocument {
  name: string;
  uploadedDay: string | null;
  documentDate?: string | null;
  entities?: { type: string; name: string }[];
}

/** The day `doc` is about, or null when nothing names one (the caller uses its upload day). */
export function documentDay(doc: DatedDocument): string | null {
  if (doc.documentDate && ISO_DAY.test(doc.documentDate)) return doc.documentDate;
  const limit = doc.uploadedDay;
  const mentioned = (doc.entities ?? [])
    .filter((e) => e.type === "DATE")
    .map((e) => parseDay(e.name))
    .filter((d): d is string => d != null && (!limit || d <= limit))
    .sort();
  if (mentioned.length) return mentioned[mentioned.length - 1];
  const named = dayInFileName(doc.name);
  return named && (!limit || named <= limit) ? named : null;
}
