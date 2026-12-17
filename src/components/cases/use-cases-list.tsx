"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Archive, Pencil, RotateCcw, Trash2 } from "lucide-react";
import type { RemoveMode } from "@/components/case/remove-case-modal";
import { endLanding, isLanding } from "@/lib/landing";
import { parseNotes } from "@/lib/cases/notes";
import { useArchivedCasesQuery, useCasesQuery, useUnarchiveCaseMutation } from "@/lib/cases/queries";
import { useOpenLawyerRequestsQuery } from "@/lib/lawyer-requests/api";
import { toast } from "@/lib/toast";
import { areasLabel, type Case } from "@/lib/types";
import { startNewCase } from "@/lib/wizard-store";
import { useT } from "@/components/site/language-provider";
import { useSite } from "@/components/site/site-provider";
import { offersDelete } from "@/lib/cases/removal";
import { usePendingCases } from "@/lib/cases/queries";
import { msg } from "@/lib/i18n/msg";
import { formatDayLocal } from "@/lib/format";

// The cases list follows the lawyer app's case portfolio: one entry per case with sortable dates,
// search, an Active / Archived switch, a notes line, a menu and pages of ten. The API returns all of
// a client's cases at once, so search, sort and paging happen here. This hook is all of that; the
// desktop view draws it as a table and the mobile view as cards.

export const PAGE_SIZE = 10;

export type SortField = "created" | "updated";
export type SortOrder = "asc" | "desc";
export const SORT_LABELS: Record<SortField, string> = { created: msg("Created"), updated: msg("Updated") };
export const SORT_FIELDS = Object.keys(SORT_LABELS) as SortField[];
const SORT_KEY: Record<SortField, "createdAt" | "updatedAt"> = { created: "createdAt", updated: "updatedAt" };

export type CaseMenuItem = { label: string; icon: ReactNode; onSelect: () => void; danger?: boolean };

/** "12 Nov 2026", or "2026년 11월 12일" in Korean (lib/format.ts). */
export const formatDate = (iso: string) => formatDayLocal(iso);

/** One line of what the client wrote about the case, under the parties. */
export function notesLine(notes: string) {
  const { happened, wants } = parseNotes(notes);
  return (happened || wants || notes).replace(/\s+/g, " ").trim();
}

/** Which list is shown. Pending deletion is a third view on sites with a 30-day restore (UK, PH). */
export type CasesView = "ACTIVE" | "ARCHIVED" | "PENDING";

export function useCasesList() {
  const router = useRouter();
  const t = useT();
  // A fresh draft each time: a refresh of New case keeps what's typed, a new visit doesn't.
  const newCase = () => {
    startNewCase();
    router.push("/cases/new");
  };
  const [status, setStatus] = useState<CasesView>("ACTIVE");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<{ field: SortField; order: SortOrder }>({ field: "updated", order: "desc" });
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Case | null>(null);
  const [removing, setRemoving] = useState<{ c: Case; mode: RemoveMode } | null>(null);

  const active = useCasesQuery();
  // Archived is fetched on its tab, and also when there are no active cases, so the empty Active
  // tab can point to archived cases instead of saying "Create your first case".
  const archived = useArchivedCasesQuery(status === "ARCHIVED" || active.data?.length === 0);
  // Pending deletion has its own list (pending-cases.tsx); the case lists below are not drawn there.
  const list = status === "ARCHIVED" ? archived : active;
  const { data: openRequests } = useOpenLawyerRequestsQuery();
  const restore = useUnarchiveCaseMutation();
  const { archiveBeforeDelete } = useSite();

  // Landing here with no cases at all (open, pending deletion or archived, as at sign-in) goes
  // straight to the chat that starts one (lib/landing.ts). Until the lists have loaded, and while
  // they are empty, nothing is drawn so the empty page never flashes.
  const landing = isLanding();
  const pending = usePendingCases();
  const activeEmpty = active.data?.length === 0;
  const noCases = activeEmpty && pending.data?.length === 0 && archived.data?.length === 0;
  const anyCase = (active.data?.length ?? 0) > 0 || (pending.data?.length ?? 0) > 0 || (archived.data?.length ?? 0) > 0;
  useEffect(() => {
    if (!landing) return;
    if (noCases) router.replace("/cases/new");
    // A client who has cases is no first-timer: archiving or deleting the last one on this page
    // leaves them here rather than sending them to the first-case chat.
    else if (anyCase) endLanding();
  }, [landing, noCases, anyCase, router]);
  const hidden = landing && (active.isPending || (activeEmpty && archived.isPending) || noCases);

  const total = active.data?.length ?? 0;
  // A site that archives before it deletes (KR) deletes at once: it has no Pending deletion.
  const pendingCount = archiveBeforeDelete ? 0 : (pending.data?.length ?? 0);
  const hasPending = pendingCount > 0;
  // The tab stays while it is open, so restoring the last case there doesn't pull it away.
  const showPendingTab = hasPending || status === "PENDING";
  const cases = total === 1 ? t("{n} case", { n: total }) : t("{n} cases", { n: total });
  const count = active.isPending ? t("Loading your cases…") : hasPending ? `${cases} · ${t("{n} pending deletion", { n: pendingCount })}` : cases;

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const key = SORT_KEY[sort.field];
    const matches = (list.data ?? []).filter(
      (c) =>
        !q ||
        [c.title, areasLabel(c.areas), c.where, notesLine(c.notes), ...c.others.map((o) => o.name)].some((text) => text.toLowerCase().includes(q)),
    );
    const direction = sort.order === "asc" ? 1 : -1;
    return matches.sort((a, b) => direction * (Date.parse(a[key]) - Date.parse(b[key])));
  }, [list.data, search, sort]);

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const current = Math.min(page, totalPages);
  const shown = rows.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  /** Everything up to the current page, for the phone's "Show more". */
  const shownThrough = rows.slice(0, current * PAGE_SIZE);

  const switchStatus = (next: CasesView) => {
    setStatus(next);
    setPage(1);
  };
  // The sorted column again reverses it; another column starts newest first.
  const switchSort = (field: SortField) => {
    setSort((s) => (s.field === field ? { field, order: s.order === "asc" ? "desc" : "asc" } : { field, order: "desc" }));
    setPage(1);
  };
  const applySort = (field: SortField, order: SortOrder) => {
    setSort({ field, order });
    setPage(1);
  };
  const updateSearch = (value: string) => {
    setSearch(value);
    setPage(1);
  };

  const menuFor = (c: Case): CaseMenuItem[] =>
    status === "ACTIVE"
      ? [
          { label: t("Edit details"), icon: <Pencil size={14} />, onSelect: () => setEditing(c) },
          { label: t("Archive case"), icon: <Archive size={14} />, onSelect: () => setRemoving({ c, mode: "archive" }) },
          // An archive-first site (KR) deletes only from Archived.
          ...(offersDelete(archiveBeforeDelete, "ACTIVE")
            ? [{ label: t("Delete case"), icon: <Trash2 size={14} />, onSelect: () => setRemoving({ c, mode: "delete" }), danger: true }]
            : []),
        ]
      : [
          {
            label: t("Restore case"),
            icon: <RotateCcw size={14} />,
            onSelect: () => restore.mutate(c.id, { onSuccess: () => toast.success(t("Case restored.")) }),
          },
          { label: t("Delete case"), icon: <Trash2 size={14} />, onSelect: () => setRemoving({ c, mode: "delete" }), danger: true },
        ];

  const searching = search.trim() !== "";
  const emptyAll = !list.isPending && !list.error && (list.data?.length ?? 0) === 0;
  const hasArchived = (archived.data?.length ?? 0) > 0;
  // The Active / Archived switch always shows; search only once there is something to search.
  const showSearch = total > 0 || status !== "ACTIVE" || searching || hasArchived || hasPending;
  /** What the empty Active tab says, once the other lists are known: start a first case, or look in
   * Archived or Pending deletion. Never "Create your first case" while a case waits elsewhere. */
  const emptyActive: "first" | "archived" | "pending" | null =
    emptyAll && status === "ACTIVE" && !searching && !archived.isPending && !pending.isPending
      ? hasArchived
        ? "archived"
        : hasPending
          ? "pending"
          : "first"
      : null;

  return {
    newCase,
    status,
    search,
    sort,
    editing,
    setEditing,
    removing,
    setRemoving,
    list,
    restore,
    openRequests,
    hidden,
    total,
    count,
    rows,
    totalPages,
    current,
    shown,
    shownThrough,
    setPage,
    switchStatus,
    switchSort,
    applySort,
    updateSearch,
    menuFor,
    searching,
    emptyAll,
    showSearch,
    emptyActive,
    showPendingTab,
  };
}

export type CasesList = ReturnType<typeof useCasesList>;
