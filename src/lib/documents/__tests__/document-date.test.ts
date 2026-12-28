import { describe, expect, it } from "vitest";
import { dayInFileName, documentDay, parseDay } from "../document-date";

describe("parseDay", () => {
  it("reads the usual written dates", () => {
    expect(parseDay("20 March 2026")).toBe("2026-03-20");
    expect(parseDay("1 Mar 2025")).toBe("2025-03-01");
    expect(parseDay("March 20, 2026")).toBe("2026-03-20");
    expect(parseDay("3rd of May 2025")).toBe("2025-05-03");
    expect(parseDay("2026-03-20")).toBe("2026-03-20");
    expect(parseDay("2026.03.20")).toBe("2026-03-20");
    expect(parseDay("March 2026")).toBe("2026-03-01");
  });

  it("reads a numeric date only when it can't be read the other way round", () => {
    expect(parseDay("20/03/2026")).toBe("2026-03-20");
    expect(parseDay("03/20/2026")).toBe("2026-03-20");
    expect(parseDay("03/04/2026")).toBeNull();
  });

  it("gives null for no date or an impossible one", () => {
    expect(parseDay("within 14 days")).toBeNull();
    expect(parseDay("31 February 2026")).toBeNull();
    expect(parseDay("summary 2025")).toBeNull();
  });
});

describe("dayInFileName", () => {
  it("finds a date in a file name", () => {
    expect(dayInFileName("rent-receipt-03-may-2025.pdf")).toBe("2025-05-03");
    expect(dayInFileName("payslip_2025-04.pdf")).toBe("2025-04-01");
    expect(dayInFileName("bank-statement-2026-03-20.pdf")).toBe("2026-03-20");
    expect(dayInFileName("scan 20250312.jpg")).toBe("2025-03-12");
    expect(dayInFileName("checkout-photos-march-2026.zip")).toBe("2026-03-01");
    expect(dayInFileName("deposit-scheme-search.pdf")).toBeNull();
    expect(dayInFileName("IMG_0042.jpg")).toBeNull();
  });
});

describe("documentDay", () => {
  const date = (name: string) => ({ type: "DATE", name });

  it("prefers the timeline date", () => {
    expect(documentDay({ name: "a-2024-01-01.pdf", uploadedDay: "2026-12-15", documentDate: "2025-03-01", entities: [date("1 June 2025")] })).toBe("2025-03-01");
  });

  it("then takes the latest date mentioned that isn't after the upload", () => {
    expect(documentDay({ name: "letter.pdf", uploadedDay: "2026-12-15", entities: [date("1 Mar 2025"), date("20 March 2026"), date("21 December 2026"), { type: "PERSON", name: "May 2026" }] })).toBe("2026-03-20");
  });

  it("then a date in the file name, else null", () => {
    expect(documentDay({ name: "rent-receipt-03-may-2025.pdf", uploadedDay: "2026-12-15", entities: [date("next Friday")] })).toBe("2025-05-03");
    expect(documentDay({ name: "notice-2027-01-01.pdf", uploadedDay: "2026-12-15" })).toBeNull();
    expect(documentDay({ name: "photo.jpg", uploadedDay: null })).toBeNull();
  });
});
