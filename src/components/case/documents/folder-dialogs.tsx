"use client";

import { useState } from "react";
import { ArrowLeft, ChevronRight, Folder } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { useT } from "@/components/site/language-provider";
import { useFolderPath, useFolders } from "@/lib/cases/folders";

/** "Move to…": browse the case's folders and pick where the items go — the top level or any folder.
 * Folders being moved are hidden, so nothing moves into itself (the API refuses a subfolder too). */
export function MoveToFolderModal({
  caseId,
  title,
  startFolderId,
  hiddenFolderIds,
  pending,
  error,
  onClose,
  onMove,
}: {
  caseId: string;
  title: string;
  startFolderId: string | null;
  hiddenFolderIds?: ReadonlySet<string>;
  pending: boolean;
  error?: string | null;
  onClose: () => void;
  onMove: (folderId: string | null) => void;
}) {
  const t = useT();
  const [folderId, setFolderId] = useState<string | null>(startFolderId);
  const folders = useFolders(caseId, folderId);
  const path = useFolderPath(caseId, folderId);
  const current = path.data?.at(-1);
  const visible = (folders.data ?? []).filter((f) => !hiddenFolderIds?.has(f.id));
  return (
    <Modal open title={title} locked={pending} onClose={onClose}>
      <div className="flex flex-col gap-3">
        {folderId ? (
          <button type="button" onClick={() => setFolderId(current?.parentId ?? null)} className="flex min-h-11 items-center gap-1 text-sm font-semibold">
            <ArrowLeft size={15} aria-hidden />
            {current?.name ?? "…"}
          </button>
        ) : (
          <p className="text-sm font-semibold">{t("All documents")}</p>
        )}
        <ul className="max-h-72 min-h-24 overflow-y-auto rounded-lg border border-line">
          {folders.isLoading ? (
            <li className="p-3 text-sm text-ink-2">{t("Loading…")}</li>
          ) : visible.length === 0 ? (
            <li className="p-3 text-sm text-ink-2">{t("No folders here.")}</li>
          ) : (
            visible.map((f) => (
              <li key={f.id}>
                <button type="button" onClick={() => setFolderId(f.id)} className="flex min-h-11 w-full items-center gap-2 px-3 text-left text-sm hover:bg-subtle">
                  <Folder size={18} aria-hidden className="shrink-0 fill-amber-100 text-amber-700" />
                  <span className="min-w-0 flex-1 truncate">{f.name}</span>
                  <ChevronRight size={16} aria-hidden className="text-ink-2" />
                </button>
              </li>
            ))
          )}
        </ul>
        {error && <p role="alert">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="quiet" disabled={pending} onClick={onClose}>
            {t("Cancel")}
          </Button>
          <Button disabled={pending || folderId === startFolderId} onClick={() => onMove(folderId)}>
            {t("Move here")}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

/** Rename a folder: one field, Enter saves. No slash: it separates folders in an uploaded path. */
export function RenameFolderModal({
  initialName,
  pending,
  error,
  onClose,
  onSave,
}: {
  initialName: string;
  pending: boolean;
  error?: string | null;
  onClose: () => void;
  onSave: (name: string) => void;
}) {
  const t = useT();
  const [name, setName] = useState(initialName);
  const trimmed = name.trim();
  const valid = trimmed.length > 0 && trimmed.length <= 255 && !/[/\\]/.test(trimmed);
  return (
    <Modal open title={t("Rename folder")} locked={pending} onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (valid && trimmed !== initialName) onSave(trimmed);
        }}
      >
        <label className="flex flex-col gap-1">
          {t("Folder name")}
          <input className="min-h-11 max-w-full rounded-lg border border-line-input bg-surface px-2 text-sm" required maxLength={255} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        {!valid && trimmed && <p role="alert">{t("A folder name can't contain / or \\.")}</p>}
        {error && <p role="alert">{error}</p>}
        <Button type="submit" disabled={!valid || pending || trimmed === initialName}>
          {t("Rename")}
        </Button>
      </form>
    </Modal>
  );
}

/** Confirms archiving or deleting a folder, saying how much it reaches. Delete can't be undone. */
export function ConfirmFolderModal({
  kind,
  name,
  count,
  pending,
  error,
  onClose,
  onConfirm,
}: {
  kind: "archive" | "delete";
  name: string;
  count: number;
  pending: boolean;
  error?: string | null;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const t = useT();
  const remove = kind === "delete";
  return (
    <Modal open title={remove ? t("Delete \"{name}\"?", { name }) : t("Archive \"{name}\"?", { name })} locked={pending} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <p className="text-sm">
          {remove
            ? t("This deletes the folder, its subfolders and {n} files in them for good. It can't be undone.", { n: count })
            : t("The folder, its subfolders and {n} files in them move to Archived folders. You can restore them later.", { n: count })}
        </p>
        {error && <p role="alert">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="quiet" disabled={pending} onClick={onClose}>
            {t("Cancel")}
          </Button>
          <Button variant={remove ? "danger" : "primary"} disabled={pending} onClick={onConfirm}>
            {remove ? t("Delete folder") : t("Archive folder")}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
