"use client";

import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, ChevronDown, ChevronUp, FileText, Folder, Loader2, RotateCcw, X } from "lucide-react";
import { useT } from "@/components/site/language-provider";
import { formatBytes } from "@/lib/format";
import { batchTotals, useUploadsStore, type UploadBatch } from "@/lib/uploads/uploads-store";
import { dismissConfirmation, restoreConfirmations, retryConfirmation, useConfirmations, type Confirmation } from "@/lib/uploads/confirmation";
import { useSession } from "@/lib/auth/session";
import { useQueryClient } from "@tanstack/react-query";
import { invalidateUploadedDocuments } from "@/lib/cases/queries";

function ConfirmationRow({ entry }: { entry: Confirmation }) {
  const t = useT();
  const client = useQueryClient();
  const checking = entry.state === "retrying";
  const retry = async () => {
    await retryConfirmation(entry.key);
    invalidateUploadedDocuments(client, entry.ownerId, entry.caseId);
  };
  return (
    <li className="flex items-center gap-2 px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold" title={entry.names.join(", ")}>{entry.names.join(", ")}</p>
        {entry.state === "review" ? (
          <a href={`/cases/${encodeURIComponent(entry.caseId)}?tab=docs`} target="_blank" rel="noopener noreferrer" className="text-xs text-ink-2 underline">
            {t("Check Documents before uploading these files again.")}
          </a>
        ) : <p className="text-xs text-ink-2">{t("Upload confirmation pending")}</p>}
      </div>
      {entry.state !== "review" && (
        <button type="button" disabled={checking} onClick={() => void retry()} aria-label={t("Retry confirmation")} className="flex size-8 items-center justify-center rounded-full hover:bg-subtle">
          {checking ? <Loader2 size={14} className="animate-spin" /> : <RotateCcw size={14} />}
        </button>
      )}
      <button type="button" disabled={checking} onClick={() => dismissConfirmation(entry.key)} aria-label={t("Dismiss")} className="flex size-8 items-center justify-center rounded-full hover:bg-subtle">
        <X size={14} aria-hidden />
      </button>
    </li>
  );
}

function BatchRow({ batch }: { batch: UploadBatch }) {
  const t = useT();
  const dismiss = useUploadsStore((s) => s.dismiss);
  const [showFailures, setShowFailures] = useState(false);
  const totals = batchTotals(batch);
  const pct = totals.size ? Math.min(100, (totals.loaded / totals.size) * 100) : totals.active ? 0 : 100;
  const failures = [...batch.rows.values()].filter((r) => r.status === "failed");
  const Icon = batch.isFolder ? Folder : FileText;
  // A plain number is "how many files" (useUploadDocumentsMutation's label for several).
  const label = /^\d+$/.test(batch.label) ? t("{n} files", { n: totals.count }) : batch.label;

  let status: string;
  if (totals.active) {
    status = batch.isFolder
      ? t("{done} of {count}", { done: totals.done, count: totals.count })
      : `${formatBytes(totals.loaded)} / ${formatBytes(totals.size)}`;
  } else if (totals.failed) {
    status = t("{done} uploaded, {failed} failed", { done: totals.done, failed: totals.failed });
  } else if (totals.cancelled && !totals.done) {
    status = t("Cancelled");
  } else {
    status = `${t("{done} of {count}", { done: totals.done, count: totals.count })} · ${formatBytes(totals.size)}`;
  }

  return (
    <li className="flex flex-col gap-1.5 px-4 py-3">
      <div className="flex items-center gap-2.5">
        <Icon size={16} aria-hidden className={`shrink-0 ${batch.isFolder ? "fill-amber-100 text-amber-700" : "text-ink-2"}`} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm">{label}</p>
          <p className={`truncate text-xs ${totals.failed && !totals.active ? "text-error" : "text-ink-2"}`}>{status}</p>
        </div>
        {totals.active ? (
          <>
            <Loader2 size={16} aria-hidden className="shrink-0 animate-spin text-gold" />
            <button type="button" onClick={batch.cancel} className="flex size-8 shrink-0 items-center justify-center rounded-full hover:bg-subtle" aria-label={t("Cancel upload")}>
              <X size={14} aria-hidden />
            </button>
          </>
        ) : (
          <>
            {totals.failed ? <AlertCircle size={16} aria-hidden className="shrink-0 text-error" /> : totals.done ? <CheckCircle2 size={16} aria-hidden className="shrink-0 text-emerald-700" /> : null}
            {batch.retry && (
              <button
                type="button"
                onClick={() => {
                  batch.retry?.();
                  dismiss(batch.id);
                }}
                className="flex size-8 shrink-0 items-center justify-center rounded-full hover:bg-subtle"
                aria-label={t("Retry failed files")}
              >
                <RotateCcw size={14} aria-hidden />
              </button>
            )}
            <button type="button" onClick={() => dismiss(batch.id)} className="flex size-8 shrink-0 items-center justify-center rounded-full hover:bg-subtle" aria-label={t("Dismiss")}>
              <X size={14} aria-hidden />
            </button>
          </>
        )}
      </div>
      {totals.active && (
        <div role="progressbar" aria-label={label} aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} className="h-1 w-full overflow-hidden rounded-full bg-subtle">
          <div className="h-full rounded-full bg-gold transition-[width] duration-300" style={{ width: `${pct}%` }} />
        </div>
      )}
      {failures.length > 0 && !totals.active && (
        <div>
          <button type="button" onClick={() => setShowFailures((v) => !v)} className="text-xs text-error underline underline-offset-2">
            {showFailures ? t("Hide failed files") : t("Show failed files")}
          </button>
          {showFailures && (
            <ul className="mt-1 max-h-32 space-y-0.5 overflow-y-auto text-xs text-ink-2">
              {failures.map((row, i) => (
                <li key={`${row.name}-${i}`} className="break-words">
                  <b className="text-ink">{row.name}</b> — {row.error}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </li>
  );
}

/** The bottom-right upload panel, the same as the lawyer app's: one row per folder or set of files,
 * with progress, Cancel, and Retry for failed files. Mounted once in the app shell, so an upload
 * keeps showing across pages; warns before the tab closes while anything is still uploading. */
export function UploadPanel() {
  const t = useT();
  const batches = useUploadsStore((s) => s.batches);
  const userId = useSession((s) => s.user?.id);
  const entries = useConfirmations((s) => s.entries);
  const confirmations = entries.filter((e) => e.ownerId === userId && e.state !== "sending");
  useEffect(() => {
    if (userId) restoreConfirmations(userId);
  }, [userId]);
  const clearFinished = useUploadsStore((s) => s.clearFinished);
  const [collapsed, setCollapsed] = useState(false);
  const active = batches.filter((b) => b.cancel);

  useEffect(() => {
    if (!active.length) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [active.length]);

  if (!batches.length && !confirmations.length) return null;
  const count = active.reduce((n, b) => n + batchTotals(b).count, 0);

  return (
    <section aria-label={t("Uploads")} className="fixed right-4 bottom-4 z-50 w-[22rem] max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-line bg-surface shadow-2xl">
      <header className="flex items-center gap-2 bg-subtle px-4 py-2.5">
        <p className="min-w-0 flex-1 truncate text-sm font-semibold">{active.length ? t("Uploading {n} files", { n: count }) : confirmations.length ? t("Uploads") : t("Uploads complete")}</p>
        <button type="button" onClick={() => setCollapsed((v) => !v)} className="flex size-8 items-center justify-center rounded-full hover:bg-surface" aria-label={collapsed ? t("Show uploads") : t("Hide uploads")}>
          {collapsed ? <ChevronUp size={16} aria-hidden /> : <ChevronDown size={16} aria-hidden />}
        </button>
        {!active.length && !confirmations.length && (
          <button type="button" onClick={clearFinished} className="flex size-8 items-center justify-center rounded-full hover:bg-surface" aria-label={t("Close")}>
            <X size={16} aria-hidden />
          </button>
        )}
      </header>
      {!collapsed && (
        <ul className="max-h-80 divide-y divide-line overflow-y-auto">
          {confirmations.map((entry) => <ConfirmationRow key={entry.key} entry={entry} />)}
          {[...batches].reverse().map((batch) => (
            <BatchRow key={batch.id} batch={batch} />
          ))}
        </ul>
      )}
    </section>
  );
}
