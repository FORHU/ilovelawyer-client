import { describe, it, expect } from "vitest";
import { applyDocumentView, documentKind, filterTests } from "../filter-sort";
import type { CaseDocument } from "@/lib/types";

const doc = (id: string, name: string, status: CaseDocument["status"], uploadedAt: string): CaseDocument =>
  ({ id, name, status, uploadedAt, size: 1000 }) as CaseDocument;

const docs = [
  doc("a", "Contract.pdf", "READY", "2026-10-01T10:00:00Z"),
  doc("b", "bank-statement.pdf", "READY", "2026-10-03T10:00:00Z"),
  doc("c", "Scan.png", "FAILED", "2026-10-02T10:00:00Z"),
  doc("d", "notes.txt", "PENDING", "2026-10-04T10:00:00Z"),
];
const cited: Record<string, number> = { a: 3, b: 0, c: 0, d: 0 };
const used = (d: CaseDocument) => cited[d.id] ?? 0;
const ids = (list: CaseDocument[]) => list.map((d) => d.id);
const view = (over: Partial<Parameters<typeof applyDocumentView>[1]> = {}) =>
  ids(applyDocumentView(docs, { filter: "all", sort: "newest", query: "", ...over }, used));

describe("filterTests", () => {
  it("sorts documents into attention, used and unused", () => {
    expect(ids(docs.filter(filterTests(used).attention))).toEqual(["c"]);
    expect(ids(docs.filter(filterTests(used).used))).toEqual(["a"]);
    // A file still being read is not "not used yet": it hasn't been read.
    expect(ids(docs.filter(filterTests(used).unused))).toEqual(["b"]);
  });

  it("keeps a failed file under attention while it's read again, until it's READY (#192)", () => {
    const retrying = { ...doc("e", "scan2.png", "PENDING", "2026-10-05T10:00:00Z"), failureReason: "CORRUPTED" as const };
    const attention = filterTests(used).attention;
    expect(attention(retrying)).toBe(true);
    expect(attention({ ...retrying, status: "FAILED" })).toBe(true);
    expect(attention({ ...retrying, status: "READY", failureReason: null })).toBe(false);
    // A first upload still being read has no reason: not under attention.
    expect(attention(doc("f", "new.pdf", "PENDING", "2026-10-06T10:00:00Z"))).toBe(false);
  });
});

describe("applyDocumentView", () => {
  it("sorts newest and oldest first", () => {
    expect(view({ sort: "newest" })).toEqual(["d", "b", "c", "a"]);
    expect(view({ sort: "oldest" })).toEqual(["a", "c", "b", "d"]);
  });

  it("sorts by name and by how much is cited", () => {
    expect(view({ sort: "name" })).toEqual(["b", "a", "d", "c"]);
    expect(view({ sort: "cited" })[0]).toBe("a");
  });

  it("keeps the given order for documents that tie", () => {
    expect(view({ sort: "cited" })).toEqual(["a", "b", "c", "d"]);
  });

  it("searches names without regard to case or surrounding spaces", () => {
    expect(view({ query: "  CONTRACT " })).toEqual(["a"]);
    expect(view({ query: "xyz" })).toEqual([]);
  });

  it("finds the right original by its visible note when filenames match", () => {
    const original = doc("payment", "IMG_1042.png", "READY", "2026-10-01T10:00:00Z");
    const items = [original, { ...original, id: "rent", note: "March Rent paid", noteBy: "CLIENT" as const }];
    const query = { filter: "all" as const, sort: "newest" as const, query: "  RENT  " };
    expect(ids(applyDocumentView(items, query, used))).toEqual(["rent"]);
    expect(applyDocumentView(items, { ...query, filter: "attention" }, used)).toEqual([]);
  });

  it("combines a filter with a search, and does not change the list it was given", () => {
    expect(view({ filter: "unused", query: "bank" })).toEqual(["b"]);
    expect(ids(docs)).toEqual(["a", "b", "c", "d"]);
  });
});

it("searches the full case by document type or category and combines exact category and status filters", () => {
  const many = Array.from({ length: 45 }, (_, i) => ({ ...docs[0], id: `row-${i}`, category: "Contracts" }));
  const receipt = { ...docs[2], documentType: "Payment confirmation", category: "Bank receipts" };
  const documents = [...many, receipt];
  for (const query of ["CONFIRMATION", "RECEIPTS"]) {
    expect(ids(applyDocumentView(documents, { filter: "all", sort: "newest", query }, used))).toEqual([receipt.id]);
  }
  expect(ids(applyDocumentView(documents, { filter: "attention", sort: "name", query: "", category: "Bank receipts" }, used))).toEqual([receipt.id]);
  expect(applyDocumentView(documents, { filter: "all", sort: "name", query: "", category: "Bank" }, used)).toHaveLength(0);
});


it("combines folder, file kind and note search across 295 originals before pagination", () => {
  const earlier = Array.from({ length: 294 }, (_, i) => ({ ...docs[0], id: `receipt-${i}`, category: "Rent" }));
  const last = { ...docs[2], id: "older-photo", name: "IMG_4431.HEIC", category: "Rent", note: "Receipt from landlord" };
  expect(ids(applyDocumentView([...earlier, last], { filter: "all", sort: "name", query: "landlord", category: "Rent", kind: "Image" }, used))).toEqual([last.id]);
  expect(documentKind("Voice memo 2026-12-04 10.22.webm")).toBe("Audio");
  expect(documentKind("phone.mp4")).toBe("Video");
  expect(documentKind("records.xlsx")).toBe("Document");
});
