"use client";

import { FilePicker } from "@/components/ui/file-picker";
import { Button } from "@/components/ui/button";
import { useT } from "@/components/site/language-provider";
import { useWizardFiles } from "@/components/wizard/steps";
import { offeredExtensions } from "@/lib/cases/limits";
import { useRefreshStoryCase } from "@/lib/cases/story";
import { retryStoryUpload, useStoryUploads } from "@/lib/cases/story-uploads";

export function StoryFilePicker({ disabled }: { disabled: boolean }) {
  const t = useT();
  const { files, limits, rejected, add, removeFile } = useWizardFiles();
  return <div className="grid gap-2">
    <FilePicker onPick={add} accept={offeredExtensions(limits).map(ext => `.${ext}`).join(",")}>
      {open => <Button variant="soft" className="justify-self-start" disabled={disabled} onClick={open}>{t("Attach files (optional)")}</Button>}
    </FilePicker>
    {files.length > 0 && <p className="text-sm text-ink-2">{t("Review these files in the proof step before adding them to your case.")}</p>}
    {files.map((file, i) => <div className="flex items-center gap-3 text-sm" key={`${file.name}-${i}`}>
      <span className="break-all">{file.name}</span><Button variant="quiet" size="sm" disabled={disabled} onClick={() => removeFile(i)} aria-label={t("Remove {name}", { name: file.name })}>{t("Remove")}</Button>
    </div>)}
    {rejected.map((message, i) => <p role="alert" key={i} className="text-sm text-error">{message}</p>)}
  </div>;
}

export function StoryUploadStatus({ caseId, pendingOnly = false }: { caseId: string; pendingOnly?: boolean }) {
  const t = useT();
  const items = useStoryUploads(caseId).filter(item => !pendingOnly || item.status !== "ready");
  const refresh = useRefreshStoryCase();
  if (!items.length) return null;
  return <ul aria-live="polite" aria-label={t("Story attachments")} className="grid gap-1 rounded-input border border-line bg-surface px-4 py-2 text-sm">
    {items.map((item, i) => <li key={i} className="flex flex-wrap items-center gap-2">
      <span className="break-all">{item.name}</span>
      <span>{item.status === "ready" ? t("Ready for proof review") : item.status === "saving" ? t("Preparing for proof review…") : t("File could not be saved.")}</span>
      {item.status === "failed" && <Button variant="quiet" size="sm" onClick={() => retryStoryUpload(caseId, item, () => refresh(caseId))}>{t("Retry")}</Button>}
    </li>)}
  </ul>;
}
