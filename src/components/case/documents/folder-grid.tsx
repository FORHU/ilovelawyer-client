"use client";

import { useState } from "react";
import { Archive, ArchiveRestore, ChevronRight, Folder, FolderInput, MoreVertical, Pencil, Sparkles, Trash2 } from "lucide-react";
import { useT } from "@/components/site/language-provider";
import { formatBytes } from "@/lib/format";
import {
  useArchiveFolder,
  useArchivedFolders,
  useDeleteFolder,
  useFolderPath,
  useMoveFolder,
  useRenameFolder,
  useRestoreFolder,
  type CaseFolder,
} from "@/lib/cases/folders";
import { ConfirmFolderModal, MoveToFolderModal, RenameFolderModal } from "./folder-dialogs";

/** "All documents › Evidence › 2024": the way back up from the open folder. */
export function FolderBreadcrumbs({ caseId, folderId, open }: { caseId: string; folderId: string | null; open: (id: string | null) => void }) {
  const t = useT();
  const path = useFolderPath(caseId, folderId);
  if (!folderId) return null;
  const crumbs = path.data ?? [];
  return (
    <nav aria-label={t("Folder path")} className="flex min-w-0 flex-wrap items-center gap-1 text-sm">
      <button type="button" onClick={() => open(null)} className="min-h-11 text-ink-2 hover:text-ink">
        {t("All documents")}
      </button>
      {crumbs.map((crumb, i) => (
        <span key={crumb.id} className="flex min-w-0 items-center gap-1">
          <ChevronRight size={14} aria-hidden className="text-ink-2" />
          {i === crumbs.length - 1 ? (
            <b aria-current="page" className="truncate">
              {crumb.name}
            </b>
          ) : (
            <button type="button" onClick={() => open(crumb.id)} className="min-h-11 max-w-40 truncate text-ink-2 hover:text-ink">
              {crumb.name}
            </button>
          )}
        </span>
      ))}
    </nav>
  );
}

function errorText(err: unknown) {
  return err instanceof Error ? err.message : null;
}

/** One level of folders as cards: open one to go in, ⋯ to rename, move or archive it. Folders the
 * AI made are tagged "AI", as in the lawyer app. */
export function FolderGrid({ caseId, folders, open }: { caseId: string; folders: CaseFolder[]; open: (id: string) => void }) {
  const t = useT();
  const [menu, setMenu] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<CaseFolder | null>(null);
  const [moving, setMoving] = useState<CaseFolder | null>(null);
  const [archiving, setArchiving] = useState<CaseFolder | null>(null);
  const rename = useRenameFolder(caseId);
  const move = useMoveFolder(caseId);
  const archive = useArchiveFolder(caseId);
  if (!folders.length) return null;
  return (
    <>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {folders.map((f) => (
          <div key={f.id} className="relative">
            <button
              type="button"
              onClick={() => open(f.id)}
              className="flex w-full min-w-0 items-center gap-2 rounded-xl border border-line bg-surface py-3 pr-10 pl-3 text-left hover:border-line-hover"
            >
              <Folder size={25} aria-hidden className="shrink-0 fill-amber-100 text-amber-700" />
              <span className="min-w-0">
                <span className="flex min-w-0 items-center gap-1">
                  <b className="truncate text-sm">{f.name}</b>
                  {f.origin === "AI" && (
                    <span title={t("Sorted by AI")} className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-chip px-1.5 text-[10px] font-semibold text-ink-soft">
                      <Sparkles size={10} aria-hidden />
                      AI
                    </span>
                  )}
                </span>
                <small className="text-ink-2">
                  {t(f.documentCount === 1 ? "{n} file" : "{n} files", { n: f.documentCount })}
                  {f.totalBytes ? ` · ${formatBytes(f.totalBytes)}` : ""}
                </small>
              </span>
            </button>
            <div className="absolute top-1.5 right-1.5">
              <button
                type="button"
                aria-label={t("Folder actions for {name}", { name: f.name })}
                aria-expanded={menu === f.id}
                onClick={() => setMenu(menu === f.id ? null : f.id)}
                className="flex size-8 items-center justify-center rounded-full text-ink-2 hover:bg-subtle"
              >
                <MoreVertical size={15} aria-hidden />
              </button>
              {menu === f.id && (
                <div role="menu" className="absolute right-0 z-10 mt-1 w-44 overflow-hidden rounded-lg border border-line bg-surface shadow-lg" onMouseLeave={() => setMenu(null)}>
                  {[
                    { icon: Pencil, label: t("Rename"), act: () => setRenaming(f) },
                    { icon: FolderInput, label: t("Move to…"), act: () => setMoving(f) },
                    { icon: Archive, label: t("Archive folder"), act: () => setArchiving(f) },
                  ].map(({ icon: Icon, label, act }) => (
                    <button
                      key={label}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenu(null);
                        act();
                      }}
                      className="flex min-h-11 w-full items-center gap-2 px-3 text-left text-sm hover:bg-subtle"
                    >
                      <Icon size={15} aria-hidden />
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
      {renaming && (
        <RenameFolderModal
          initialName={renaming.name}
          pending={rename.isPending}
          error={errorText(rename.error)}
          onClose={() => {
            rename.reset();
            setRenaming(null);
          }}
          onSave={(name) => rename.mutate({ folderId: renaming.id, name }, { onSuccess: () => setRenaming(null) })}
        />
      )}
      {moving && (
        <MoveToFolderModal
          caseId={caseId}
          title={t("Move {name}", { name: moving.name })}
          startFolderId={moving.parentId}
          hiddenFolderIds={new Set([moving.id])}
          pending={move.isPending}
          error={errorText(move.error)}
          onClose={() => {
            move.reset();
            setMoving(null);
          }}
          onMove={(parentId) => move.mutate({ folderId: moving.id, parentId }, { onSuccess: () => setMoving(null) })}
        />
      )}
      {archiving && (
        <ConfirmFolderModal
          kind="archive"
          name={archiving.name}
          count={archiving.documentCount}
          pending={archive.isPending}
          error={errorText(archive.error)}
          onClose={() => {
            archive.reset();
            setArchiving(null);
          }}
          onConfirm={() => archive.mutate(archiving.id, { onSuccess: () => setArchiving(null) })}
        />
      )}
    </>
  );
}

/** Archived folders, with Restore and Delete. Like a document, a folder can only be deleted once
 * archived. Shown at the top level, folded until opened. */
export function ArchivedFolders({ caseId }: { caseId: string }) {
  const t = useT();
  const [openList, setOpenList] = useState(false);
  const archived = useArchivedFolders(caseId);
  const restore = useRestoreFolder(caseId);
  const remove = useDeleteFolder(caseId);
  const [deleting, setDeleting] = useState<CaseFolder | null>(null);
  const folders = archived.data ?? [];
  if (!folders.length) return null;
  return (
    <details className="rounded-lg border border-line p-3" open={openList} onToggle={(e) => setOpenList((e.target as HTMLDetailsElement).open)}>
      <summary className="cursor-pointer font-semibold">{t("Archived folders ({n})", { n: folders.length })}</summary>
      <ul className="mt-3 flex flex-col divide-y divide-line">
        {folders.map((f) => (
          <li key={f.id} className="flex flex-wrap items-center gap-2 py-2">
            <Folder size={20} aria-hidden className="shrink-0 text-ink-2" />
            <span className="min-w-0 flex-1">
              <b className="block truncate text-sm">{f.name}</b>
              <small className="text-ink-2">{t(f.documentCount === 1 ? "{n} file" : "{n} files", { n: f.documentCount })}</small>
            </span>
            <button
              type="button"
              disabled={restore.isPending}
              onClick={() => restore.mutate(f.id)}
              className="flex min-h-11 items-center gap-1 rounded-full border border-line-input px-3 text-sm disabled:opacity-50"
            >
              <ArchiveRestore size={14} aria-hidden />
              {t("Restore")}
            </button>
            <button type="button" onClick={() => setDeleting(f)} className="flex min-h-11 items-center gap-1 rounded-full px-3 text-sm text-error">
              <Trash2 size={14} aria-hidden />
              {t("Delete folder")}
            </button>
          </li>
        ))}
      </ul>
      {restore.isError && <p role="alert">{errorText(restore.error)}</p>}
      {deleting && (
        <ConfirmFolderModal
          kind="delete"
          name={deleting.name}
          count={deleting.documentCount}
          pending={remove.isPending}
          error={errorText(remove.error)}
          onClose={() => {
            remove.reset();
            setDeleting(null);
          }}
          onConfirm={() => remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
        />
      )}
    </details>
  );
}
