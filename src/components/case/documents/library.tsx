"use client";

import { ArrowLeft, FileAudio, FileImage, FileText, FileVideo } from "lucide-react";
import { useT } from "@/components/site/language-provider";
import { documentKind, documentKindLabels } from "@/lib/documents/filter-sort";
import { formatBytes, formatDay } from "@/lib/format";
import type { CaseDocument } from "@/lib/types";
import { useDocumentStatus } from "../document-row";

const styles = {
  PDF: [FileText, "bg-rose-50 text-rose-800"],
  Image: [FileImage, "bg-emerald-50 text-emerald-800"],
  Audio: [FileAudio, "bg-violet-50 text-violet-800"],
  Video: [FileVideo, "bg-amber-50 text-amber-800"],
  Document: [FileText, "bg-sky-50 text-sky-800"],
} as const;

function FileIcon({ name, large = false }: { name: string; large?: boolean }) {
  const [Icon, color] = styles[documentKind(name)];
  return (
    <span
      aria-hidden
      className={`flex shrink-0 items-center justify-center ${color} ${large ? "h-[88px] w-full rounded-t-xl sm:h-[100px]" : "size-9 rounded-lg"}`}
    >
      <Icon size={large ? 32 : 18} />
    </span>
  );
}

/** The case's most recently added files, at the top level when nothing is being searched. Folders
 * are their own section (FolderGrid). */
export function DocumentDiscovery({ recent, open }: { recent: CaseDocument[]; open: (id: string) => void }) {
  const t = useT();
  if (!recent.length) return null;
  return (
    <section>
      <h3 className="mb-3 text-lg font-semibold">{t("Recent files")}</h3>
      <div className="grid grid-flow-col auto-cols-[min(70%,230px)] snap-x snap-mandatory gap-3 overflow-x-auto pb-1 sm:grid-flow-row sm:grid-cols-3">
        {recent.map((d) => (
          <RecentCard key={d.id} doc={d} open={() => open(d.id)} />
        ))}
      </div>
    </section>
  );
}

/** #410 (QA L7): the status a file shows while it isn't ready, the same in the recent card and the
 * list row, so the two never disagree about one file. Null once it's ready. */
function useStatusText(doc: CaseDocument) {
  const t = useT(),
    status = useDocumentStatus(doc);
  return doc.status === "READY" ? null : t(status.text);
}

function RecentCard({ doc, open }: { doc: CaseDocument; open: () => void }) {
  const t = useT(),
    statusText = useStatusText(doc);
  return (
    <button
      type="button"
      onClick={open}
      className="min-w-0 snap-start rounded-xl border border-line bg-surface text-left hover:border-line-hover"
    >
      <FileIcon name={doc.name} large />
      <span className="block truncate px-3 pt-2 text-sm font-semibold">{doc.name}</span>
      <span className="block truncate px-3 pb-3 text-xs text-ink-2">
        {t(documentKindLabels[documentKind(doc.name)])} · {statusText ?? (doc.folderName || t("Unfiled"))}
      </span>
    </button>
  );
}

const columns =
  "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 sm:grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)_7.5rem_4.5rem]";
export function ListHeading({ name, back, total }: { name: string; back?: () => void; total: number }) {
  const t = useT();
  return (
    <div>
      {back && (
        <button type="button" className="flex min-h-11 items-center gap-1 text-sm" onClick={back}>
          <ArrowLeft aria-hidden size={15} />
          {t("All documents")}
        </button>
      )}
      <h3 className="break-words text-lg font-semibold">
        {name} <span className="rounded-full bg-chip px-2 text-sm text-ink-soft">{total}</span>
      </h3>
    </div>
  );
}

export function DocumentsHead() {
  const t = useT();
  return (
    <div
      aria-hidden
      className={`${columns} hidden border-b border-line bg-subtle px-3 py-2 text-xs text-ink-2 sm:grid`}
    >
      <span>{t("File name")}</span>
      <span>{t("Folder")}</span>
      <span>{t("Date added")}</span>
      <span>{t("Size")}</span>
    </div>
  );
}

export function LibraryRow({
  doc,
  open,
  highlighted,
}: {
  doc: CaseDocument;
  open: () => void;
  highlighted: boolean;
}) {
  const t = useT(),
    statusText = useStatusText(doc);
  return (
    <button
      type="button"
      onClick={open}
      className={`${columns} min-h-14 w-full border-b border-line px-3 py-2 text-left hover:bg-subtle ${highlighted ? "bg-warn-bg" : ""}`}
    >
      <span className="flex min-w-0 items-center gap-2">
        <FileIcon name={doc.name} />
        <span className="min-w-0">
          <b className="block truncate text-sm">{doc.name}</b>
          <small className="block truncate text-ink-2">
            {doc.note || t(documentKindLabels[documentKind(doc.name)])}
            {statusText && ` · ${statusText}`}
          </small>
        </span>
      </span>
      <span className="hidden truncate text-xs text-ink-2 sm:block">{doc.folderName || t("Unfiled")}</span>
      <span className="hidden text-xs text-ink-2 sm:block">{formatDay(doc.uploadedAt)}</span>
      <span className="text-xs text-ink-2">{doc.size == null ? "—" : formatBytes(doc.size)}</span>
    </button>
  );
}
