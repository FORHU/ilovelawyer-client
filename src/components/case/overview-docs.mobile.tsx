"use client";

import { useRef, useState } from "react";
import { ArrowUpDown, Mail, RotateCw, Search, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FilePicker } from "@/components/ui/file-picker";
import { ResidentNumberWarning } from "@/components/ui/resident-number-warning";
import { GmailImportModal } from "@/components/gmail/gmail-import-modal";
import { BottomSheet, SheetRow } from "@/components/mobile/bottom-sheet";
import { ChatBar } from "@/components/mobile/chat";
import { describeLimits } from "@/lib/cases/limits";
import { cn } from "@/lib/cn";
import { FILTERS, SORTS } from "@/lib/documents/filter-sort";
import { formatBytes } from "@/lib/format";
import { DocumentCardMobile } from "./document-card.mobile";
import { UploadingRow } from "./document-row";
import { EvidenceSuggestionBanner } from "./evidence-suggestion-banner";
import { HeldEvidencePanel } from "@/components/evidence/held-evidence-panel";
import { DocumentSuggestions } from "@/components/evidence/evidence-banner";
import type { DocumentsProps } from "./overview-docs";
import { CategorySelectionRow, DocumentCategories, useCategorySelection } from "./document-categories";
import { DocumentListMore } from "./document-list-more";
import { useDocuments } from "./use-documents";
import { useT } from "@/components/site/language-provider";
import { useSite } from "@/components/site/site-provider";

/** The phone's Documents: cards instead of a table, a sheet for each file's details and actions,
 * and Upload in a bar at the bottom where the thumb is. There is no drag-and-drop zone on a phone. */
export function DocumentsMobile({ c, focusDocumentId, onFocused, onOpenOverview }: DocumentsProps) {
  const {
    upload, limits, failed, citations, opener, leftOver, uploading, filter, setFilter, sort, setSort, query, setQuery,
    add, retry, usedCount, tests, needle, visible, matches, categoryFilter, setCategoryFilter, matchCount, loadMore, totalBytes, hasAny, registerRow, missingEvidence, nextGap, uploadForGap,
  } = useDocuments(c, focusDocumentId, onFocused);
  const [sorting, setSorting] = useState(false);
  const selection = useCategorySelection(c.id, c.documents);
  const scrollRoot = useRef<HTMLDivElement>(null);
  const [gmailOpen, setGmailOpen] = useState(false);
  const t = useT();
  const aiOpen = useSite().intakeChat === "open";

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {opener.modal}
      <div ref={scrollRoot} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="flex flex-col gap-3.5 px-4 pb-6 pt-4">
          <ResidentNumberWarning />
          <div className="flex flex-col gap-0.5">
            <h2 className="font-display text-[24px] font-normal tracking-[-0.02em]">{t("Documents")}</h2>
            <span className="text-[13px] leading-[1.45] text-ink-2">
              {c.documents.length === 1 ? t("{n} file", { n: 1 }) : t("{n} files", { n: c.documents.length })}
              {totalBytes > 0 && ` · ${formatBytes(totalBytes)}`}
              {aiOpen && ` · ${t("the AI reads each one and cites it in your overview")}`}
            </span>
          </div>

          <HeldEvidencePanel caseId={c.id} documents={c.documents} query={query} />
          <DocumentSuggestions
            caseId={c.id}
            fallback={<EvidenceSuggestionBanner gap={nextGap} message={missingEvidence?.suggestion?.message ?? null} onUpload={uploadForGap} />}
          />

          {leftOver.length > 0 && (
            <div className="flex flex-col gap-3 rounded-card border border-error-line bg-error-bg px-4 py-3">
              <div className="text-[13.5px] leading-[1.5] text-error-ink">
                {leftOver.length === 1
                  ? t("1 file didn't upload when your case was created: {names}.", { names: leftOver.map((f) => f.name).join(", ") })
                  : t("{n} files didn't upload when your case was created: {names}.", { n: leftOver.length, names: leftOver.map((f) => f.name).join(", ") })}
              </div>
              <Button variant="soft" size="lg" className="w-full" onClick={retry} disabled={upload.isPending}>
                <RotateCw size={14} aria-hidden />
                {t("Try again")}
              </Button>
            </div>
          )}
          {failed.length > 0 && (
            <div role="alert" className="text-[13.5px] text-error">
              {failed.join(" ")}
            </div>
          )}

          {!hasAny && (
            <div className="rounded-card border border-dashed border-line-input px-4 py-8 text-center text-[15px] leading-[1.5] text-ink-2">
              {aiOpen ? t("No documents yet. Add contracts, messages or notices so the AI can use them.") : t("No documents yet. Add contracts, messages or notices to keep them with your case.")}
            </div>
          )}

          {hasAny && (
            <>
              <div className="flex items-center gap-2">
                <label className="relative flex min-w-0 flex-1 items-center">
                  <Search size={16} aria-hidden className="pointer-events-none absolute left-3.5 text-ink-2" />
                  <input
                    type="search"
                    aria-label={t("Search documents")}
                    placeholder={t("Search name, note or category")}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    className="h-11 w-full rounded-full border border-line-input bg-surface pl-10 pr-3.5 outline-none focus-visible:border-gold"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setSorting(true)}
                  aria-label={t("Sort: {sort}", { sort: t(SORTS.find((s) => s.key === sort)?.label ?? "") })}
                  data-no-tap
                  className="flex size-11 shrink-0 items-center justify-center rounded-full border border-line-input bg-surface text-ink-2 active:bg-chip"
                >
                  <ArrowUpDown size={18} aria-hidden="true" />
                </button>
              </div>

              <DocumentCategories caseId={c.id} documents={c.documents} matches={matches} selection={selection} categoryFilter={categoryFilter} onFilter={setCategoryFilter} />
              <div role="group" aria-label={t("Filter documents")} className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4">
                {FILTERS.map((f) => {
                  const on = filter === f.key;
                  return (
                    <button
                      key={f.key}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setFilter(f.key)}
                      data-no-tap
                      className={cn(
                        "min-h-11 shrink-0 whitespace-nowrap rounded-full border px-4 text-[14px] font-medium",
                        on ? "border-ink bg-ink text-white" : "border-line-input bg-surface text-ink active:bg-chip",
                      )}
                    >
                      {t(f.label)} <span className="opacity-70">{c.documents.filter(tests[f.key]).length}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-col gap-2.5">
                {visible.map((d) => (
                  <CategorySelectionRow key={d.id} selection={selection} doc={d}>
                    <DocumentCardMobile
                      caseId={c.id}
                      d={d}
                      usedIn={usedCount(d)}
                      cites={citations.get(d.id) ?? []}
                      highlighted={focusDocumentId === d.id}
                      onOpen={() => opener.open(d.id)}
                      opening={opener.openingId === d.id}
                      openError={opener.errorFor(d.id)}
                      onOpenOverview={onOpenOverview}
                      rowRef={registerRow(d.id)}
                    />
                  </CategorySelectionRow>
                ))}
                {filter === "all" && !categoryFilter && !needle && uploading.length > 0 && (
                  <div className="overflow-hidden rounded-card border border-line bg-surface">
                    {uploading.map((file, i) => (
                      <UploadingRow key={`${file.name}-${i}`} file={file} />
                    ))}
                  </div>
                )}
                {visible.length === 0 && (filter !== "all" || categoryFilter || needle || uploading.length === 0) && (
                  <div className="py-8 text-center text-[14px] text-ink-2">{t("No documents match.")}</div>
                )}
                <DocumentListMore shown={visible.length} total={matchCount} onMore={loadMore} scrollRoot={scrollRoot} />
              </div>
            </>
          )}
        </div>
      </div>

      <ChatBar>
        <div className="flex gap-2">
          <Button variant="soft" size="lg" className="shrink-0" onClick={() => setGmailOpen(true)} aria-label={t("Find emails in Gmail")}>
            <Mail size={16} aria-hidden />
            {t("Gmail")}
          </Button>
          <FilePicker onPick={add}>
            {(open) => (
              <Button variant="dark" size="lg" className="min-w-0 flex-1" onClick={open} disabled={upload.isPending}>
                <Upload size={16} aria-hidden />
                {upload.isPending ? t("Uploading…") : t("Upload documents")}
              </Button>
            )}
          </FilePicker>
        </div>
        <p className="mt-2 text-center text-[11.5px] leading-[1.4] text-muted">{describeLimits(limits)}</p>
      </ChatBar>

      <GmailImportModal caseId={c.id} open={gmailOpen} onClose={() => setGmailOpen(false)} />

      <BottomSheet open={sorting} onClose={() => setSorting(false)} title={t("Sort documents")}>
        {SORTS.map((s) => (
          <SheetRow
            key={s.key}
            selected={sort === s.key}
            onSelect={() => {
              setSort(s.key);
              setSorting(false);
            }}
          >
            {t(s.label)}
          </SheetRow>
        ))}
      </BottomSheet>
    </div>
  );
}
