"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { checkFiles, useLimitsQuery } from "@/lib/cases/limits";
import { useSensitiveInfoGate } from "@/lib/consent/sensitive-info";
import { citationsByDocument } from "@/lib/cases/citations";
import { useIntakeQuery, useUploadDocumentsMutation, useUploadForGapMutation, useUploadingFiles } from "@/lib/cases/queries";
import { applyDocumentView, filterTests, type DocumentKind, type FilterKey, type SortKey } from "@/lib/documents/filter-sort";
import { DOCUMENT_BATCH_SIZE, documentWindowLimit } from "@/lib/documents/document-window";
import { DocumentUploadSelection } from "@/lib/documents/upload-selection";
import { nextSuggestedGap, useMissingEvidenceQuery } from "@/lib/documents/evidence-gaps";
import { useFailedUploads, useFailedUploadsOf } from "@/lib/failed-uploads";
import type { Case, CaseDocument } from "@/lib/types";
import { useFileDrop } from "@/lib/use-file-drop";
import { createFolderTree, folderKeys } from "@/lib/cases/folders";
import { useQueryClient } from "@tanstack/react-query";
import { useSession } from "@/lib/auth/session";
import { topLevelFolder, type CollectedUpload } from "@/lib/uploads/collect-entries";
import { useT } from "@/components/site/language-provider";
import { useOpenDocument } from "./document-row";

/** Everything the Documents tab reads and does, shared by its desktop and mobile views. The views
 * only decide how it is laid out. With `uploadToFolder` (the Documents workspace) it browses the
 * case's nested folders: `folderId` is the open one (null = the top level), the list shows that
 * folder's files until a search or filter looks across all of them, and uploads go into it. */
export function useDocuments(c: Case, focusDocumentId?: string | null, onFocused?: () => void, uploadToFolder = false) {
  const t = useT();
  const upload = useUploadDocumentsMutation(c.id);
  const uploadForGapMutation = useUploadForGapMutation(c.id);
  const ensureAgreed = useSensitiveInfoGate();
  const { data: limits } = useLimitsQuery();
  const { data: intake } = useIntakeQuery(c.id, c.documents.some((d) => d.status === "PENDING"));
  const { data: missingEvidence } = useMissingEvidenceQuery(c.id);
  const [failed, setFailed] = useState<string[]>([]);
  const citations = useMemo(() => citationsByDocument(intake), [intake]);
  const opener = useOpenDocument(c.id, c.documents);
  /** Files from the wizard that didn't upload when the case was made (kept in memory only). */
  const leftOver = useFailedUploadsOf(c.id);
  const rows = useRef<Record<string, HTMLDivElement | null>>({});
  /** Files still uploading, here or from the chat: listed as rows until they're on the case. */
  const uploading = useUploadingFiles(c.id);
  /** The row asking whether to remove its document, if any. */
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterKey>("all");
  const [kind, setKind] = useState<DocumentKind | "">("");
  const [sort, setSort] = useState<SortKey>("newest");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [query, setQuery] = useState("");
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [folderId, setFolderId] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const userId = useSession((s) => s.user?.id);

  // The folder cards are their own query. Whenever the case's documents change place — an upload
  // from here or the chat, a move, or the AI filing a document into its folder once it's read
  // (which can make that folder) — they're refetched, so the cards match the files.
  const placement = c.documents.map((d) => `${d.id}:${d.folderId ?? ""}`).sort().join(",");
  const seenPlacement = useRef(placement);
  useEffect(() => {
    if (seenPlacement.current === placement) return;
    seenPlacement.current = placement;
    void queryClient.invalidateQueries({ queryKey: folderKeys.all(userId, c.id) });
  }, [placement, queryClient, userId, c.id]);

  // A document link from Overview selects that file: adjust state while rendering, not in an effect.
  const [seenFocus, setSeenFocus] = useState<string | null>(null);
  if ((focusDocumentId ?? null) !== seenFocus) setSeenFocus(focusDocumentId ?? null);
  if (focusDocumentId && focusDocumentId !== seenFocus) {
    setPickedId(focusDocumentId);
    // Open the folder it's in, so its row is on screen.
    setFolderId(c.documents.find((d) => d.id === focusDocumentId)?.folderId ?? null);
    setFilter("all");
    setCategoryFilter("");
    setKind("");
    setQuery("");
  }

  const destination = JSON.stringify([userId, c.id, folderId]);
  const [current, setCurrent] = useState(() => ({ destination, selection: new DocumentUploadSelection() }));
  if (destination !== current.destination) setCurrent({ destination, selection: new DocumentUploadSelection() });
  const { selection } = current;
  const add = async (picked: File[], source: "picker" | "drop" = "picker") => {
    const { accepted, rejected } = checkFiles(picked, limits);
    setFailed(rejected);
    await selection.add(accepted, source, async (files) => {
      await ensureAgreed();
      const input = uploadToFolder
        ? { files, folderId, label: files.length === 1 ? files[0]!.name : `${files.length}` }
        : files;
      try {
        const result = await upload.mutateAsync(input);
        setFailed((prev) => [...prev, ...result.failed.map((f) => f.reason)]);
        return result.failed.map((f) => f.file);
      } catch (err) {
        setFailed((prev) => [...prev, err instanceof Error ? err.message : t("Something went wrong. Try again.")]);
        return files;
      }
    });
  };

  /** A whole folder (picked or dropped): its tree is made in the open folder with the uploaded
   * names, then every file goes into its folder, skipping AI categorization. */
  const addFolder = async (collected: CollectedUpload) => {
    const { accepted, rejected } = checkFiles(collected.files.map((f) => f.file), limits);
    setFailed(rejected.length ? [t("{n} files were skipped: their type can't be read.", { n: rejected.length })] : []);
    const keep = new Set(accepted);
    const files = collected.files.filter((f) => keep.has(f.file));
    if (!files.length && !collected.directories.length) return;
    await ensureAgreed();
    let folders: Record<string, string>;
    try {
      ({ folders } = await createFolderTree(c.id, folderId, collected.directories));
      // An empty folder uploads nothing, so it's shown from here.
      void queryClient.invalidateQueries({ queryKey: folderKeys.all(userId, c.id) });
    } catch (err) {
      setFailed([err instanceof Error ? err.message : t("Could not create the folder. Check the name and try again.")]);
      return;
    }
    if (!files.length) return;
    const dirOf = new Map(files.map(({ file, dir }) => [file, dir]));
    const tops = [...new Set(collected.directories.map((d) => d.split("/")[0]))];
    upload.mutate(
      {
        files: files.map((f) => f.file),
        isFolder: true,
        label: tops.length === 1 ? tops[0]! : `${files.length}`,
        perFile: (file) => {
          const dir = dirOf.get(file) ?? "";
          return dir ? { folderId: folders[dir], category: topLevelFolder(dir) } : { folderId };
        },
      },
      { onSuccess: (r) => setFailed((prev) => [...prev, ...r.failed.map((f) => f.reason)]) },
    );
  };

  const { dragging, dragProps } = useFileDrop((files) => void add(files, "drop"), false, uploadToFolder ? (collecting) => void collecting.then(addFolder) : undefined);

  const retry = () => {
    const files = leftOver;
    useFailedUploads.getState().clear(c.id);
    setFailed([]);
    upload.mutate(files, {
      onSuccess: (r) => {
        setFailed(r.failed.map((f) => f.reason));
        // Whatever still failed stays available to try again.
        const stillFailed = files.filter((f) => r.failed.some((x) => x.name === f.name));
        useFailedUploads.getState().set(c.id, stillFailed);
      },
    });
  };

  const usedCount = (d: CaseDocument) => citations.get(d.id)?.length ?? 0;
  const tests = filterTests(usedCount);
  const needle = query.trim().toLowerCase();
  // Browsing a folder shows only its files. The top level is "All documents": every file in the
  // case, each with its folder named in the list. A search or filter also looks across the case.
  const browsing = uploadToFolder && !needle && !kind && filter === "all" && !categoryFilter;
  const pool = useMemo(() => (browsing && folderId ? c.documents.filter((d) => d.folderId === folderId) : c.documents), [browsing, c.documents, folderId]);
  const matches = useMemo(() => applyDocumentView(pool, { filter, sort, query, category: categoryFilter, kind },
    (document) => citations.get(document.id)?.length ?? 0), [pool, filter, sort, query, categoryFilter, kind, citations]);
  const viewKey = JSON.stringify([c.id, filter, sort, needle, categoryFilter, kind, browsing ? folderId : null]);
  const [window, setWindow] = useState({ viewKey, limit: DOCUMENT_BATCH_SIZE });
  const limit = documentWindowLimit(window, viewKey, matches, focusDocumentId);
  if (window.viewKey !== viewKey || window.limit !== limit) setWindow({ viewKey, limit });
  const visible = matches.slice(0, limit);
  const nextId = matches[visible.length]?.id;
  const keyboardTarget = useRef<string | null>(null);
  const loadMore = (keyboard = false) => {
    if (!nextId) return;
    if (keyboard) keyboardTarget.current = nextId;
    setWindow({ viewKey, limit: limit + DOCUMENT_BATCH_SIZE });
  };

  useEffect(() => {
    if (!keyboardTarget.current) return;
    rows.current[keyboardTarget.current]?.querySelector<HTMLButtonElement>("button")?.focus();
    keyboardTarget.current = null;
  }, [limit]);

  const focusInView = Boolean(focusDocumentId && visible.some((d) => d.id === focusDocumentId));
  useEffect(() => {
    if (!focusDocumentId || !focusInView) return;
    const row = rows.current[focusDocumentId];
    if (!document.querySelector('[role="dialog"]')) row?.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
    row?.scrollIntoView({ behavior: "smooth", block: "center" });
    const timer = setTimeout(() => onFocused?.(), 1600);
    return () => clearTimeout(timer);
  }, [focusDocumentId, focusInView, onFocused]);

  // Only a document the list is showing can be the one picked, so its Remove has a row to confirm in.
  const picked = visible.find((d) => d.id === pickedId) ?? null;
  const totalBytes = c.documents.reduce((sum, d) => sum + (d.size ?? 0), 0);
  const hasAny = c.documents.length > 0 || uploading.length > 0;
  // #159: CW's pick of the single most useful thing to upload next, from the case's open
  // CaseMissingEvidence gaps — not CaseIntake.missing, see evidence-gaps.ts's own note on why.
  const nextGap = nextSuggestedGap(missingEvidence);
  const uploadForGap = async (gapId: string, file: File) => {
    // Same consent gate as `add` above (#173): a gap-targeted upload reaches the AI exactly the
    // same way a plain one does, so it needs the same wait, not a second path that skips it.
    await ensureAgreed();
    uploadForGapMutation.mutate({ file, missingEvidenceId: gapId });
  };

  return {
    onPickerOpen: selection.openPicker, onPickerCancel: selection.closePicker,
    upload, limits, failed, citations, opener, leftOver, uploading, confirmingId, setConfirmingId, filter, setFilter, kind, setKind, sort, setSort,
    query, setQuery, pickedId, setPickedId, dragging, dragProps, add, addFolder, folderId, setFolderId, browsing, retry, usedCount, tests, needle, visible, matches, categoryFilter, setCategoryFilter, matchCount: matches.length, loadMore, picked, totalBytes, hasAny, intake,
    missingEvidence, nextGap, uploadForGap,
    registerRow: (id: string) => (el: HTMLDivElement | null) => {
      rows.current[id] = el;
    },
  };
}
