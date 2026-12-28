import { formatDateTime, formatDayLocal } from "@/lib/format";
import { currentLang, currentLocale, tr } from "@/lib/i18n/translate";
import type { Case } from "@/lib/types";

const nameOf = (title: string) => title.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();

/** "22 Dec, 10:42:05" ("12월 22일 오전 10:42:05"): formatDateTime, to the second. */
const withSeconds = (iso: string) =>
  new Date(iso).toLocaleString(currentLocale(), { day: "numeric", month: currentLang() === "ko" ? "long" : "short", hour: "numeric", minute: "2-digit", second: "2-digit" });

/** What tells apart cases with the same title (#436), by case id: "Created 22 Dec 2026", or with the
 * time ("Created 22 Dec, 10:42") when they were made the same day, down to the second when that's
 * what it takes. Nothing for a title only one has. */
export function lookAlikeLabels(cases: Pick<Case, "id" | "title" | "createdAt">[]): Map<string, string> {
  const labels = new Map<string, string>();
  const byName = new Map<string, typeof cases>();
  for (const c of cases) {
    const same = byName.get(nameOf(c.title));
    if (same) same.push(c);
    else byName.set(nameOf(c.title), [c]);
  }
  for (const same of byName.values()) {
    if (same.length < 2) continue;
    // Each case takes the shortest date no other one has; only those still alike go on to the next.
    let left = same;
    for (const format of [formatDayLocal, formatDateTime, withSeconds]) {
      const dates = left.map((c) => format(c.createdAt));
      const times = new Map<string, number>();
      for (const date of dates) times.set(date, (times.get(date) ?? 0) + 1);
      left.forEach((c, i) => labels.set(c.id, tr("Created {date}", { date: dates[i] })));
      left = left.filter((_, i) => times.get(dates[i])! > 1);
      if (!left.length) break;
    }
  }
  return labels;
}
