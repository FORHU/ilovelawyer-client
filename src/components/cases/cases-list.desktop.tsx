"use client";

import Link from "next/link";
import { Archive, ArrowDown, ArrowUp, ArrowUpDown, FolderPlus, Plus, Search, Trash2, X } from "lucide-react";
import { EditCaseModal } from "@/components/case/edit-case-modal";
import { RemoveCaseModal } from "@/components/case/remove-case-modal";
import { ActionMenu } from "@/components/ui/action-menu";
import { Button, buttonClass } from "@/components/ui/button";
import { ErrorBox } from "@/components/ui/banner";
import { Eyebrow } from "@/components/ui/misc";
import { notesText } from "@/lib/cases/notes";
import { cn } from "@/lib/cn";
import { requestStatusText } from "@/lib/lawyer-requests/tab-status";
import { areasLabel, otherPartyNames } from "@/lib/types";
import { startNewCase } from "@/lib/wizard-store";
import { DraftsSection } from "./drafts";
import { PendingCasesList } from "./pending-cases";
import { SORT_FIELDS, SORT_LABELS, formatDate, notesLine, useCasesList, type SortField, type SortOrder } from "./use-cases-list";
import { useT } from "@/components/site/language-provider";

/** Name, created, updated, lawyer, menu. Tighter below 1280px, so every column fits a tablet. */
const GRID =
  "grid grid-cols-[minmax(140px,1fr)_120px_120px_110px_44px] items-center gap-3 xl:grid-cols-[minmax(180px,1fr)_120px_120px_150px_44px] xl:gap-4";

const toggleTrack = "flex items-center gap-1 rounded-full border border-line bg-subtle p-1";
const toggleButton = (active: boolean) =>
  cn(
    "h-8 rounded-full border px-4 text-[11px] font-semibold uppercase tracking-[1px] transition-colors",
    active ? "border-line bg-surface text-ink shadow-sm" : "border-transparent text-muted hover:text-ink",
  );

function SortHeader({ field, sort, onSort }: { field: SortField; sort: { field: SortField; order: SortOrder }; onSort: (f: SortField) => void }) {
  const active = sort.field === field;
  const Icon = !active ? ArrowUpDown : sort.order === "asc" ? ArrowUp : ArrowDown;
  const t = useT();
  return (
    <button
      type="button"
      onClick={() => onSort(field)}
      data-no-tap
      className={cn(
        "-mx-1 inline-flex items-center gap-1.5 justify-self-start rounded px-1 py-0.5 uppercase tracking-[1px] transition-colors hover:text-ink",
        active && "text-ink",
      )}
    >
      {t(SORT_LABELS[field])}
      <Icon size={12} className={active ? "" : "opacity-40"} aria-hidden />
      <span className="sr-only">{active ? (sort.order === "asc" ? t("Sorted oldest first") : t("Sorted newest first")) : t("Sort by this column")}</span>
    </button>
  );
}

function ListSkeleton() {
  return (
    <div aria-hidden>
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className={cn("border-b border-line px-4 py-4", GRID)}>
          <div className="flex flex-col gap-2">
            <div className="h-4 w-3/5 animate-pulse rounded bg-chip" />
            <div className="h-3 w-2/5 animate-pulse rounded bg-chip" />
          </div>
          <div className="h-3 w-20 animate-pulse rounded bg-chip" />
          <div className="h-3 w-20 animate-pulse rounded bg-chip" />
          <div className="h-3 w-24 animate-pulse rounded bg-chip" />
          <div className="size-8 animate-pulse justify-self-end rounded-full bg-chip" />
        </div>
      ))}
    </div>
  );
}

export function CasesListDesktop() {
  const {
    newCase, status, search, sort, editing, setEditing, removing, setRemoving, list, restore, openRequests, hidden,
    count, totalPages, current, shown, lookAlikes, setPage, switchStatus, switchSort, updateSearch, menuFor,
    searching, emptyAll, showSearch, emptyActive, showPendingTab,
  } = useCasesList();
  const t = useT();
  /** Active or Archived: the case table. Pending deletion draws its own list. */
  const caseList = status !== "PENDING";

  if (hidden) return <div className="flex-1" />;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">
      <div className="mx-auto flex w-full max-w-[1080px] flex-1 flex-col gap-6 px-6 pb-8 pt-8 lg:px-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-1.5">
            <Eyebrow>{t("Case portfolio")}</Eyebrow>
            <h1 className="font-display text-[32px] font-normal tracking-[-0.02em]">{t("Your cases")}</h1>
            <div data-tour="cases-count" className="text-sm text-ink-2">
              {t("{count}. Each case is free.", { count })}
            </div>
          </div>
          <Link href="/cases/new" onClick={startNewCase} data-tour="new-case" className={buttonClass("primary", "md", "no-underline text-white hover:text-white")}>
            <Plus size={15} />
            {t("New case")}
          </Link>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {showSearch && (
            <div className="relative flex w-full items-center sm:max-w-80">
              <Search size={16} className="pointer-events-none absolute left-4 text-muted" aria-hidden />
              <input
                type="text"
                value={search}
                onChange={(e) => updateSearch(e.target.value)}
                placeholder={t("Search your cases")}
                aria-label={t("Search your cases")}
                className="box-border h-11 w-full rounded-full border border-line-input bg-surface pl-11 pr-9 text-base text-ink outline-none transition-colors hover:border-line-hover focus:border-ink-2 h-10 text-[13px]"
              />
              {searching && (
                <button
                  type="button"
                  aria-label={t("Clear search")}
                  onClick={() => updateSearch("")}
                  className="absolute right-3 flex size-5 items-center justify-center rounded-full text-muted hover:text-ink"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          )}

          <div className={toggleTrack} role="group" aria-label={t("Which cases")}>
            <button type="button" aria-pressed={status === "ACTIVE"} onClick={() => switchStatus("ACTIVE")} className={toggleButton(status === "ACTIVE")}>
              {t("Active")}
            </button>
            <button type="button" aria-pressed={status === "ARCHIVED"} onClick={() => switchStatus("ARCHIVED")} className={toggleButton(status === "ARCHIVED")}>
              {t("Archived")}
            </button>
            {showPendingTab && (
              <button type="button" aria-pressed={status === "PENDING"} onClick={() => switchStatus("PENDING")} className={toggleButton(status === "PENDING")}>
                {t("Pending deletion")}
              </button>
            )}
          </div>
        </div>

        {status === "ACTIVE" && !searching && <DraftsSection />}
        {status === "PENDING" && <PendingCasesList search={search} />}

        {caseList && list.error && <ErrorBox message={list.error.message} />}
        {restore.error && <ErrorBox message={restore.error.message} />}

        {caseList && list.isPending && <ListSkeleton />}

        {caseList && !list.isPending && !list.error && shown.length > 0 && (
          <div className="overflow-x-auto">
            <div className={cn("min-w-[614px] xl:min-w-[720px] border-b border-line px-4 py-3 text-[10px] font-semibold uppercase tracking-[1px] text-muted", GRID)}>
              <span>{t("Case")}</span>
              {SORT_FIELDS.map((f) => (
                <SortHeader key={f} field={f} sort={sort} onSort={switchSort} />
              ))}
              <span>{t("Lawyer")}</span>
              <span />
            </div>
            <div className="min-w-[614px] xl:min-w-[720px]">
              {shown.map((c) => {
                const openRequest = openRequests?.get(c.id);
                const note = notesLine(c.notes);
                const title = (
                  <>
                    <span className="truncate font-display text-[16px] leading-tight tracking-[-0.02em] text-ink">{c.title}</span>
                    {lookAlikes.has(c.id) && <span className="text-[12px] text-ink-2">{lookAlikes.get(c.id)}</span>}
                    <span className="truncate text-[12px] text-ink-2">
                      {otherPartyNames(c).length > 0 ? otherPartyNames(c).join(" · ") : t("No other party listed")}
                    </span>
                    {note && (
                      <span className="truncate text-[12px] text-muted" title={notesText(c.notes)}>
                        {note}
                      </span>
                    )}
                    <span className="text-[11px] text-muted">
                      {areasLabel(c.areas)} · {c.documents.length === 1 ? t("{n} document", { n: 1 }) : t("{n} documents", { n: c.documents.length })}
                    </span>
                  </>
                );
                return (
                  <div
                    key={c.id}
                    className={cn(
                      "rounded-lg border-b border-line px-4 py-4 transition-colors hover:bg-subtle",
                      GRID,
                    )}
                  >
                    {status === "ACTIVE" ? (
                      <Link href={`/cases/${c.id}`} className="flex min-w-0 flex-col gap-1 text-ink no-underline">
                        {title}
                      </Link>
                    ) : (
                      <div className="flex min-w-0 flex-col gap-1">{title}</div>
                    )}
                    <div className="contents">
                      <span className="whitespace-nowrap text-[13px] text-ink">{formatDate(c.createdAt)}</span>
                      <span className="whitespace-nowrap text-[13px] text-ink">{formatDate(c.updatedAt)}</span>
                    </div>
                    <div className="contents">
                      <span className={cn("text-[13px]", openRequest ? "text-gold" : "text-muted")}>
                        {openRequest ? requestStatusText(openRequest) : status === "ACTIVE" ? t("No request") : t("Archived")}
                      </span>
                      <ActionMenu label={t("Actions for {title}", { title: c.title })} items={menuFor(c)} className="justify-self-end" />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {caseList && !list.isPending && !list.error && totalPages > 1 && (
          <nav aria-label={t("Pages of cases")} className="flex items-center justify-center gap-3">
            <Button variant="outline" size="sm" disabled={current === 1} onClick={() => setPage(current - 1)}>
              {t("Previous")}
            </Button>
            <span className="text-[13px] text-ink-2">
              {t("Page {current} of {total}", { current, total: totalPages })}
            </span>
            <Button variant="outline" size="sm" disabled={current === totalPages} onClick={() => setPage(current + 1)}>
              {t("Next")}
            </Button>
          </nav>
        )}

        {emptyActive === "archived" && (
          <div className="flex flex-col items-center gap-3 rounded-modal border border-dashed border-line-input px-6 py-14 text-center">
            <div className="flex size-12 items-center justify-center rounded-full border border-line text-gold">
              <Archive size={20} />
            </div>
            <div className="font-display text-2xl tracking-[-0.02em]">{t("No active cases")}</div>
            <div className="max-w-[380px] text-sm leading-[1.6] text-ink-2">{t("Your archived cases are under the Archived tab.")}</div>
            <div className="mt-1.5 flex flex-wrap justify-center gap-2">
              <Button variant="outline" onClick={() => switchStatus("ARCHIVED")}>
                {t("View archived cases")}
              </Button>
              <Button onClick={newCase}>{t("New case")}</Button>
            </div>
          </div>
        )}
        {emptyActive === "pending" && (
          <div className="flex flex-col items-center gap-3 rounded-modal border border-dashed border-line-input px-6 py-14 text-center">
            <div className="flex size-12 items-center justify-center rounded-full border border-line text-gold">
              <Trash2 size={20} />
            </div>
            <div className="font-display text-2xl tracking-[-0.02em]">{t("No active cases")}</div>
            <div className="max-w-[380px] text-sm leading-[1.6] text-ink-2">{t("A case you deleted can be restored under Pending deletion until its restore date.")}</div>
            <div className="mt-1.5 flex flex-wrap justify-center gap-2">
              <Button variant="outline" onClick={() => switchStatus("PENDING")}>
                {t("View pending deletion")}
              </Button>
              <Button onClick={newCase}>{t("New case")}</Button>
            </div>
          </div>
        )}
        {emptyActive === "first" && (
          <div className="flex flex-col items-center gap-3 rounded-modal border border-dashed border-line-input px-6 py-14 text-center">
            <div className="flex size-12 items-center justify-center rounded-full border border-line text-gold">
              <FolderPlus size={20} />
            </div>
            <div className="font-display text-2xl tracking-[-0.02em]">{t("Create your first case")}</div>
            <div className="max-w-[380px] text-sm leading-[1.6] text-ink-2">
              {t("Each case keeps your details, documents and AI consultation in one place. Free to create.")}
            </div>
            <Button className="mt-1.5" onClick={newCase}>
              {t("New case")}
            </Button>
          </div>
        )}
        {emptyAll && status === "ARCHIVED" && <div className="py-10 text-center text-sm text-ink-2">{t("No archived cases. A case you archive waits here until you restore it.")}</div>}
        {caseList && !list.isPending && !list.error && !emptyAll && shown.length === 0 && (
          <div className="py-10 text-center text-sm text-ink-2">{t("No cases match “{search}”.", { search: search.trim() })}</div>
        )}

        {editing && <EditCaseModal c={editing} onClose={() => setEditing(null)} />}
        {removing && <RemoveCaseModal c={removing.c} mode={removing.mode} onClose={() => setRemoving(null)} />}
      </div>
    </div>
  );
}
