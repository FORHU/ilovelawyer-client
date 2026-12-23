"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { FolderUp, Mail, Plus, Search, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropOverlay } from "@/components/ui/drop-overlay";
import { ErrorBoundary } from "@/components/ui/error-boundary";
import { FilePicker } from "@/components/ui/file-picker";
import { FolderPicker, canPickFolders } from "@/components/ui/folder-picker";
import { ResidentNumberWarning } from "@/components/ui/resident-number-warning";
import { GmailImportModal } from "@/components/gmail/gmail-import-modal";
import { HeldEvidencePanel } from "@/components/evidence/held-evidence-panel";
import { DocumentSuggestions } from "@/components/evidence/evidence-banner";
import { useT } from "@/components/site/language-provider";
import { Modal } from "@/components/ui/modal";
import { useCreateFolder, useFolderPath, useFolders } from "@/lib/cases/folders";
import { describeLimits } from "@/lib/cases/limits";
import {
  documentKinds,
  documentKindLabels,
  FILTERS,
  SORTS,
  type DocumentKind,
  type SortKey,
  type FilterKey,
} from "@/lib/documents/filter-sort";
import { gapForDocument } from "@/lib/documents/evidence-gaps";
import { CategorySelectionRow, DocumentCategories, useCategorySelection } from "../document-categories";
import { DocumentListMore } from "../document-list-more";
import { UploadingRow } from "../document-row";
import { EvidenceSuggestionBanner } from "../evidence-suggestion-banner";
import type { DocumentsProps } from "../overview-docs";
import { useDocuments } from "../use-documents";
import { DocumentDetails, DocumentDetailsFailed } from "./details";
import { ArchivedFolders, FolderBreadcrumbs, FolderGrid } from "./folder-grid";
import { DocumentDiscovery, DocumentsHead, LibraryRow, ListHeading } from "./library";

const control = "min-h-11 max-w-full rounded-lg border border-line-input bg-surface px-2 text-sm";
// #410: the "/" shortcut hint is for a keyboard and mouse, so it goes by input type, not by width.
const keyboardPad = "[@media(hover:hover)_and_(pointer:fine)]:pr-10";
const keyboardOnly = "hidden [@media(hover:hover)_and_(pointer:fine)]:block";
// Below sm, a secondary toolbar button is a square icon button until its row has room for labels.
const secondary = "shrink-0 max-sm:w-11 max-sm:px-0! max-sm:@min-[28rem]:w-auto max-sm:@min-[28rem]:px-4!";
const secondaryLabel = "max-sm:sr-only max-sm:@min-[28rem]:not-sr-only";

export function CaseDocumentsWorkspace({ c, focusDocumentId, onFocused, onOpenOverview }: DocumentsProps) {
  const t = useT();
  const v = useDocuments(c, focusDocumentId, onFocused, true);
  const selection = useCategorySelection(c.id, c.documents);
  const createFolder = useCreateFolder(c.id);
  // The open folder's subfolders, shown while browsing (not while searching or filtering).
  const levelFolders = useFolders(c.id, v.folderId, v.browsing);
  const openFolderName = useFolderPath(c.id, v.folderId).data?.at(-1)?.name;
  const [folderPicking] = useState(canPickFolders);
  const [folderName, setFolderName] = useState<string | null>(null);
  const [recentIds, setRecent] = useState<string[]>([]);
  const [gmail, setGmail] = useState(false);
  const scrollRoot = useRef<HTMLDivElement>(null),
    search = useRef<HTMLInputElement>(null),
    list = useRef<HTMLElement>(null);
  const selected = c.documents.find((d) => d.id === v.pickedId);
  const recent = useMemo(() => {
    const docs = [...c.documents].sort((a, b) => Date.parse(b.uploadedAt) - Date.parse(a.uploadedAt));
    const byId = new Map(docs.map((d) => [d.id, d]));
    return [...new Set([...recentIds, ...byId.keys()])]
      .flatMap((id) => (byId.has(id) ? [byId.get(id)!] : []))
      .slice(0, 3);
  }, [c.documents, recentIds]);
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (
        event.key !== "/" ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        document.querySelector('[role="dialog"]')
      )
        return;
      if (
        event.target instanceof HTMLElement &&
        (event.target.isContentEditable || event.target.closest("input,select,textarea"))
      )
        return;
      event.preventDefault();
      search.current?.focus();
    };
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, []);
  const open = (id: string) => {
    v.setPickedId(id);
    setRecent((previous) => [id, ...previous.filter((item) => item !== id)].slice(0, 3));
  };
  const organize = () => {
    selection.start();
    requestAnimationFrame(() => list.current?.scrollIntoView({ block: "start" }));
  };
  const discovery = !v.needle && !v.categoryFilter && !v.kind && v.filter === "all" && !selection.active;
  return (
    <div className="relative flex min-h-0 flex-1 flex-col" {...v.dragProps}>
      {v.opener.modal}
      {selected && !v.opener.modal && (
        // #435: an error in the sheet shows in the sheet, not over the whole case page. Keyed by the file,
        // so another file (or the same one opened again) draws afresh.
        <ErrorBoundary
          key={selected.id}
          name="Document details"
          fallback={() => <DocumentDetailsFailed name={selected.name} close={() => v.setPickedId(null)} />}
        >
          <DocumentDetails
            caseId={c.id}
            doc={selected}
            close={() => v.setPickedId(null)}
            preview={() => v.opener.open(selected.id)}
            previewing={v.opener.openingId === selected.id}
            originalError={v.opener.errorFor(selected.id)}
            citeLabels={(v.citations.get(selected.id) ?? []).map((cite) => cite.label)}
            overview={onOpenOverview}
            gap={gapForDocument(selected, v.missingEvidence?.gaps)}
          />
        </ErrorBoundary>
      )}
      {folderName !== null && (
        <Modal
          open
          title={t("New folder")}
          locked={createFolder.isPending}
          onClose={() => setFolderName(null)}
        >
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (folderName.trim() && !createFolder.isPending)
                createFolder.mutate({ name: folderName.trim(), parentId: v.folderId }, {
                  onSuccess: () => setFolderName(null),
                });
            }}
          >
            <label className="flex flex-col gap-1">
              {t("Folder name")}
              <input
                className={control}
                required
                maxLength={255}
                value={folderName}
                onChange={(event) => setFolderName(event.target.value)}
              />
            </label>
            {createFolder.isError && (
              <p role="alert">{t("Could not create the folder. Check the name and try again.")}</p>
            )}
            <Button type="submit" disabled={!folderName.trim() || createFolder.isPending}>
              {t("Create folder")}
            </Button>
          </form>
        </Modal>
      )}
      <GmailImportModal caseId={c.id} open={gmail} onClose={() => setGmail(false)} />
      {v.dragging && <DropOverlay label={t("Drop to upload")} />}
      <div ref={scrollRoot} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="mx-auto flex w-full max-w-[1180px] flex-col gap-6 px-4 py-5 sm:px-8 sm:py-8">
          <header>
            <p className="truncate text-sm text-ink-2">{c.title}</p>
            <h2 className="font-display text-3xl tracking-tight">{t("Documents")}</h2>
          </header>
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <label className="relative sm:min-w-64 sm:flex-1">
              <Search size={17} aria-hidden className="absolute top-3.5 left-3 text-ink-2" />
              <input
                ref={search}
                type="search"
                aria-label={t("Search documents")}
                placeholder={t("Search name, note or category")}
                value={v.query}
                onChange={(event) => v.setQuery(event.target.value)}
                className={`h-11 w-full rounded-lg border border-line-input bg-surface pl-10 pr-3 ${keyboardPad}`}
              />
              <kbd
                aria-hidden
                className={`pointer-events-none absolute right-3 top-3 rounded border border-line px-1.5 text-xs text-ink-2 ${keyboardOnly}`}
              >
                /
              </kbd>
            </label>
            {/* #410: on a phone the buttons share one row under the search; where that row is too
             * narrow for every label, the secondary buttons keep only their icon. */}
            <div className="flex min-w-0 gap-2 max-sm:@container">
              <FilePicker onPick={v.add} onOpen={v.onPickerOpen} onCancel={v.onPickerCancel}>
                {(choose) => (
                  <Button variant="dark" className="max-sm:min-w-0 max-sm:flex-1 max-sm:px-4!" onClick={choose}>
                    <Upload size={16} aria-hidden className="shrink-0" />
                    <span className="max-sm:truncate">
                      {openFolderName ? t("Upload to {folder}", { folder: openFolderName }) : t("Upload files")}
                    </span>
                  </Button>
                )}
              </FilePicker>
              {folderPicking && (
                <FolderPicker onPick={(collected) => void v.addFolder(collected)}>
                  {(choose) => (
                    <Button variant="soft" className={secondary} onClick={choose}>
                      <FolderUp size={16} aria-hidden className="shrink-0" />
                      <span className={secondaryLabel}>{t("Upload folder")}</span>
                    </Button>
                  )}
                </FolderPicker>
              )}
              <Button
                variant="soft"
                className={secondary}
                onClick={() => {
                  createFolder.reset();
                  setFolderName("");
                }}
              >
                <Plus size={16} aria-hidden className="shrink-0" />
                <span className={secondaryLabel}>{t("New folder")}</span>
              </Button>
            </div>
          </div>
          <ResidentNumberWarning />
          {!!v.leftOver.length && (
            <div role="alert" className="rounded-lg bg-error-bg p-3">
              <p>
                {t("{n} files didn't upload when your case was created: {names}.", {
                  n: v.leftOver.length,
                  names: v.leftOver.map((f) => f.name).join(", "),
                })}
              </p>
              <Button onClick={v.retry} disabled={v.upload.isPending}>
                {t("Try again")}
              </Button>
            </div>
          )}
          {!!v.failed.length && (
            <p role="alert" className="text-sm text-error">
              {v.failed.join(" ")}
            </p>
          )}
          {levelFolders.isError && (
            <p role="alert">
              {t("Could not load folders.")}{" "}
              <button type="button" className="underline" onClick={() => void levelFolders.refetch()}>
                {t("Try again")}
              </button>
            </p>
          )}
          {discovery && !v.folderId && <DocumentDiscovery recent={recent} open={open} />}
          <FolderBreadcrumbs caseId={c.id} folderId={v.browsing ? v.folderId : null} open={v.setFolderId} />
          {v.browsing && !selection.active && !!levelFolders.data?.length && (
            <section>
              <h3 className="mb-2 text-lg font-semibold">{t("Folders")}</h3>
              <FolderGrid caseId={c.id} folders={levelFolders.data} open={v.setFolderId} />
            </section>
          )}
          <section ref={list} className="flex flex-col gap-3">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <ListHeading
                name={
                  v.categoryFilter ||
                  (v.browsing ? (v.folderId ? (openFolderName ?? "…") : t("All documents")) : t("Search results"))
                }
                total={v.matchCount}
                back={v.categoryFilter ? () => v.setCategoryFilter("") : undefined}
              />
              <div className="flex flex-wrap gap-2">
                <select
                  aria-label={t("Filter file type")}
                  value={v.kind}
                  onChange={(e) => v.setKind(e.target.value as DocumentKind | "")}
                  className={control}
                >
                  <option value="">{t("All file types")}</option>
                  {documentKinds.map((kind) => (
                    <option key={kind} value={kind}>
                      {t(documentKindLabels[kind])}
                    </option>
                  ))}
                </select>
                <select
                  aria-label={t("Sort documents")}
                  value={v.sort}
                  onChange={(e) => v.setSort(e.target.value as SortKey)}
                  className={control}
                >
                  {SORTS.map((s) => (
                    <option key={s.key} value={s.key}>
                      {t(s.label)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            {selection.active && (
              <DocumentCategories
                caseId={c.id}
                documents={c.documents}
                matches={v.matches}
                selection={selection}
                categoryFilter={v.categoryFilter}
                onFilter={v.setCategoryFilter}
              />
            )}
            <div className="overflow-hidden rounded-xl border border-line bg-surface">
              <DocumentsHead />
              {v.visible.map((doc) => (
                <div key={doc.id} ref={v.registerRow(doc.id)}>
                  <CategorySelectionRow selection={selection} doc={doc}>
                    <LibraryRow
                      doc={doc}
                      open={() => open(doc.id)}
                      highlighted={focusDocumentId === doc.id}
                    />
                  </CategorySelectionRow>
                </div>
              ))}
              {v.uploading.map((file, i) => (
                <UploadingRow key={`${file.name}-${i}`} file={file} />
              ))}
              {!v.visible.length && !v.uploading.length && (
                <p className="p-5 text-sm text-ink-2">
                  {(v.categoryFilter || v.folderId) && !v.needle && !v.kind && v.filter === "all"
                    ? t("This folder is empty. Upload files here or move files into it.")
                    : c.documents.length
                      ? t("No documents match.")
                      : t(
                          "No documents yet. Add contracts, messages or notices to keep them with your case.",
                        )}
                </p>
              )}
              <DocumentListMore
                shown={v.visible.length}
                total={v.matchCount}
                onMore={v.loadMore}
                scrollRoot={scrollRoot}
              />
            </div>
          </section>
          <details className="rounded-lg border border-line p-3" open={v.needle ? true : undefined}>
            <summary className="cursor-pointer font-semibold">{t("Evidence tools")}</summary>
            <div className="mt-3 flex flex-col items-start gap-3">
              <div className="flex flex-wrap gap-2">
                <button type="button" className={control} onClick={organize}>
                  {t("Categorize documents")}
                </button>
                <button
                  type="button"
                  onClick={() => setGmail(true)}
                  className={`${control} flex items-center gap-2`}
                >
                  <Mail size={16} />
                  {t("From Gmail")}
                </button>
                <select
                  aria-label={t("Filter documents")}
                  value={v.filter}
                  onChange={(e) => v.setFilter(e.target.value as FilterKey)}
                  className={control}
                >
                  {FILTERS.map((f) => (
                    <option key={f.key} value={f.key}>
                      {t(f.label)}
                    </option>
                  ))}
                </select>
              </div>
              <p className="text-xs text-ink-2">{describeLimits(v.limits)}</p>
              <HeldEvidencePanel caseId={c.id} documents={c.documents} query={v.query} />
              <ArchivedFolders caseId={c.id} />
              <DocumentSuggestions
                caseId={c.id}
                fallback={
                  <EvidenceSuggestionBanner
                    gap={v.nextGap}
                    message={v.missingEvidence?.suggestion?.message ?? null}
                    onUpload={v.uploadForGap}
                  />
                }
              />
            </div>
          </details>
        </div>
      </div>
    </div>
  );
}
