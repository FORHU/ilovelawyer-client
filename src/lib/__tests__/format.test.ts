import { describe, it, expect } from "vitest";
import { afterEach } from "vitest";
import { formatBytes, firstName, formatDateTime, formatDay, formatEventDate, timeAgo, titleInitials } from "../format";
import { setCurrentLang, setCurrentLocale } from "../i18n/translate";

describe("formatBytes", () => {
  it("shows a small file in bytes", () => {
    expect(formatBytes(512)).toBe("512 B");
  });

  it("shows kilobytes without decimals", () => {
    expect(formatBytes(2048)).toBe("2 KB");
    expect(formatBytes(1536 + 300)).toBe("2 KB");
  });

  it("shows megabytes to one decimal below 10 MB, whole above", () => {
    expect(formatBytes(1.24 * 1024 ** 2)).toBe("1.2 MB");
    expect(formatBytes(24.6 * 1024 ** 2)).toBe("25 MB");
  });

  it("shows gigabytes", () => {
    expect(formatBytes(1.5 * 1024 ** 3)).toBe("1.5 GB");
  });
});

describe("formatDay", () => {
  it("shows the day, short month and year", () => {
    expect(formatDay("2026-10-23T09:30:00Z")).toBe("23 Oct 2026");
  });

  it("reads the date in UTC, so a late-evening upload keeps its day everywhere", () => {
    expect(formatDay("2026-10-23T23:59:00Z")).toBe("23 Oct 2026");
  });
});

describe("timeAgo", () => {
  const now = new Date("2026-10-29T12:00:00Z");

  it("says just now inside the first minute", () => {
    expect(timeAgo("2026-10-29T11:59:30Z", now)).toBe("just now");
  });

  it("counts minutes, hours and days, singular and plural", () => {
    expect(timeAgo("2026-10-29T11:59:00Z", now)).toBe("1 minute ago");
    expect(timeAgo("2026-10-29T11:15:00Z", now)).toBe("45 minutes ago");
    expect(timeAgo("2026-10-29T10:00:00Z", now)).toBe("2 hours ago");
    expect(timeAgo("2026-10-27T12:00:00Z", now)).toBe("2 days ago");
  });

  it("never reads as the future", () => {
    expect(timeAgo("2026-10-29T12:05:00Z", now)).toBe("just now");
  });
});

describe("formatEventDate", () => {
  it("keeps the precision it was given", () => {
    expect(formatEventDate("2026-03-06T00:00:00Z", "DAY")).toBe("6 Mar 2026");
    expect(formatEventDate("2026-03-01T00:00:00Z", "MONTH")).toBe("Mar 2026");
    expect(formatEventDate("2026-01-01T00:00:00Z", "YEAR")).toBe("2026");
  });

  it("does not turn an unknown precision into a day", () => {
    expect(formatEventDate("2026-01-01T00:00:00Z", "UNKNOWN")).toBe("Date unknown");
  });
});

describe("firstName", () => {
  it("takes the first word of a name", () => {
    expect(firstName("Priya Natarajan")).toBe("Priya");
  });

  it("ignores stray spaces", () => {
    expect(firstName("  Priya   Natarajan ")).toBe("Priya");
  });

  it("is null with no name", () => {
    expect(firstName("")).toBeNull();
    expect(firstName(undefined)).toBeNull();
  });
});

describe("formatDateTime", () => {
  it("shows day, month and time", () => {
    expect(formatDateTime("2026-10-29T10:42:00")).toBe("29 Oct, 10:42");
  });
});

describe("in Korean (the KR site)", () => {
  afterEach(() => {
    setCurrentLang("en");
    setCurrentLocale("en-GB");
  });

  it("writes a date with the month as a word, as Korean does", () => {
    setCurrentLang("ko");
    setCurrentLocale("ko-KR");
    expect(formatDay("2026-11-12T00:00:00Z")).toBe("2026년 11월 12일");
    expect(formatEventDate("2026-11-12T00:00:00Z", "MONTH")).toBe("2026년 11월");
  });

  it("says how long ago in Korean", () => {
    setCurrentLang("ko");
    setCurrentLocale("ko-KR");
    const now = new Date("2026-11-12T12:00:00Z");
    expect(timeAgo("2026-11-12T11:55:00Z", now)).toBe("5분 전");
    expect(timeAgo("2026-11-10T12:00:00Z", now)).toBe("2일 전");
  });
});

describe("titleInitials", () => {
  it("takes the first letter of the first two words", () => {
    expect(titleInitials("wage claim against Hanbit")).toBe("WC");
    expect(titleInitials("Dismissal")).toBe("D");
  });

  it("skips punctuation", () => {
    expect(titleInitials("[QA test] Hanbit")).toBe("QT");
    expect(titleInitials("(draft) #12 rent")).toBe("D1");
    expect(titleInitials("Smith & Jones")).toBe("SJ");
  });

  it("takes a whole Hangul syllable", () => {
    expect(titleInitials("[테스트] 부당해고 상담")).toBe("테부");
    expect(titleInitials("부당해고 상담".normalize("NFD"))).toBe("부상");
  });

  it("is empty for a title with no letter or number", () => {
    expect(titleInitials("")).toBe("");
    expect(titleInitials("  [ ] ")).toBe("");
  });
});
