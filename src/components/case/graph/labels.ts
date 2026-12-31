import type { T } from "@/lib/i18n/translate";
import { evidenceNames, type EntityType, type LinkEvidence, type LinkKind } from "@/lib/documents/graph";

// The words the graph shows. Graphify sends an English reason with each link; the client composes
// its own from the link's kind and the names in its evidence instead, so the reason translates.

/** "A", "A, B", "A, B and 2 more": the first names a link is about. */
export function listNames(t: T, names: string[], max = 3): string {
  if (names.length <= max) return names.join(", ");
  return t("{names} and {count} more", { names: names.slice(0, max).join(", "), count: String(names.length - max) });
}

export function linkReason(t: T, kind: LinkKind, evidence: LinkEvidence[] | null | undefined): string {
  const names = listNames(t, evidenceNames(evidence));
  switch (kind) {
    case "DUPLICATE":
      return t("Same or nearly the same text");
    case "VERSION_OF":
      return t("Looks like another version");
    case "SIMILAR_CONTENT":
      return t("Similar content");
    case "SAME_THREAD":
      return t("Same email thread");
    case "SHARES_ENTITY":
      return names ? t("Both mention {names}", { names }) : t("Mention the same things");
    case "REFERENCES":
      return names ? t("One refers to {names}, which the other is", { names }) : t("One refers to the other");
    case "SAME_EVENT":
      return names ? t("Both describe {names}", { names }) : t("Describe the same event");
  }
}

/** A short label for the kind of link, for the line's tooltip and the legend. */
export function linkKindLabel(t: T, kind: LinkKind): string {
  switch (kind) {
    case "DUPLICATE":
      return t("Duplicate");
    case "VERSION_OF":
      return t("Another version");
    case "SIMILAR_CONTENT":
      return t("Similar");
    case "SAME_THREAD":
      return t("Email thread");
    case "SHARES_ENTITY":
      return t("Shared details");
    case "REFERENCES":
      return t("Reference");
    case "SAME_EVENT":
      return t("Same event");
  }
}

export function entityTypeLabel(t: T, type: EntityType): string {
  switch (type) {
    case "PERSON":
      return t("Person");
    case "ORGANIZATION":
      return t("Organisation");
    case "DATE":
      return t("Date");
    case "EVENT":
      return t("Event");
    case "AMOUNT":
      return t("Amount");
    case "ADDRESS":
      return t("Address");
    case "ACCOUNT_OR_ID":
      return t("Account or ID");
    case "DOCUMENT_REF":
      return t("Document reference");
    case "LAW_OR_CLAUSE":
      return t("Law or clause");
  }
}

/** What sort of file it is, from its mime type or, failing that, its name. */
export function documentTypeLabel(t: T, mimeType: string | null, name: string): string {
  const mime = mimeType ?? "";
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (mime === "application/pdf" || ext === "pdf") return t("PDF");
  if (mime.startsWith("image/") || ["jpg", "jpeg", "png", "gif", "webp", "heic"].includes(ext)) return t("Image");
  if (mime.startsWith("audio/") || ["mp3", "m4a", "wav"].includes(ext)) return t("Audio");
  if (mime.startsWith("video/") || ext === "mp4") return t("Video");
  if (mime === "message/rfc822" || ["eml", "msg"].includes(ext)) return t("Email");
  if (mime.includes("wordprocessingml") || mime === "application/msword" || ["doc", "docx"].includes(ext)) return t("Word document");
  if (mime.includes("spreadsheetml") || mime === "application/vnd.ms-excel" || ["xls", "xlsx", "xlsm", "csv"].includes(ext)) return t("Spreadsheet");
  if (mime.startsWith("text/") || ext === "txt") return t("Text");
  return t("File");
}

/** The group's name from graphify, or a numbered stand-in while it hasn't one. */
export function groupLabel(t: T, label: string | null, index: number): string {
  return label ?? t("Group {number}", { number: String(index + 1) });
}
