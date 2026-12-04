import type { CaseDocument } from "@/lib/types";
import { msg } from "@/lib/i18n/msg";

export type FilterKey = "all" | "attention" | "used" | "unused";
export const documentKinds = ["PDF", "Image", "Audio", "Video", "Document"] as const;
export type DocumentKind = (typeof documentKinds)[number];
export const documentKindLabels: Record<DocumentKind, string> = {
  PDF: msg("PDF"), Image: msg("Image"), Audio: msg("Audio"), Video: msg("Video"), Document: msg("Document"),
};

export function documentKind(name: string): DocumentKind {
  const ext = name.slice(name.lastIndexOf(".") + 1).toLowerCase();
  if (ext === "pdf") return "PDF";
  if (["jpg", "jpeg", "png", "gif", "webp", "heic", "heif", "tif", "tiff", "bmp"].includes(ext)) return "Image";
  if (ext === "webm" && /^voice memo /i.test(name)) return "Audio";
  if (["mp3", "m4a", "wav", "aac", "ogg", "flac"].includes(ext)) return "Audio";
  if (["mp4", "mov", "webm", "m4v", "avi"].includes(ext)) return "Video";
  return "Document";
}

export type SortKey = "newest" | "oldest" | "name" | "cited";

export const FILTERS: { key: FilterKey; label: string }[] = [
  { key: "all", label: msg("All") },
  { key: "attention", label: msg("Needs attention") },
  { key: "used", label: msg("Used in overview") },
  { key: "unused", label: msg("Not used yet") },
];

export const SORTS: { key: SortKey; label: string }[] = [
  { key: "newest", label: msg("Newest first") },
  { key: "oldest", label: msg("Oldest first") },
  { key: "name", label: msg("Name") },
  { key: "cited", label: msg("Most cited") },
];

/** Whether a document belongs under each filter. `usedCount` is how many overview items cite it. */
export function filterTests(usedCount: (d: CaseDocument) => number): Record<FilterKey, (d: CaseDocument) => boolean> {
  return {
    all: () => true,
    // A failed file being read again keeps its reason until it's READY (#192), so it stays here meanwhile.
    attention: (d) => d.status === "FAILED" || (d.status === "PENDING" && !!d.failureReason),
    used: (d) => usedCount(d) > 0,
    unused: (d) => d.status === "READY" && usedCount(d) === 0,
  };
}

/** The documents the list shows: the chosen filter, a case-insensitive filename, document type, category or note search, and the sort.
 * Ties keep the order the API gave them. */
export function applyDocumentView(
  docs: CaseDocument[],
  view: { filter: FilterKey; sort: SortKey; query: string; category?: string; kind?: DocumentKind | "" },
  usedCount: (d: CaseDocument) => number,
): CaseDocument[] {
  const test = filterTests(usedCount)[view.filter];
  const needle = view.query.trim().toLowerCase();
  return docs
    .filter((d) => test(d) && (!view.kind || documentKind(d.name) === view.kind) && (!view.category || d.category === view.category) && (!needle || [d.name, d.note, d.category, d.documentType].some((value) => value?.toLowerCase().includes(needle))))
    .sort((a, b) => {
      if (view.sort === "name") return a.name.localeCompare(b.name);
      if (view.sort === "cited") return usedCount(b) - usedCount(a);
      const diff = new Date(a.uploadedAt).getTime() - new Date(b.uploadedAt).getTime();
      return view.sort === "oldest" ? diff : -diff;
    });
}
