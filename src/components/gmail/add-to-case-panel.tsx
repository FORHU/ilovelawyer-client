"use client";

import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { CheckCircle2, FileText, Paperclip } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorBox } from "@/components/ui/banner";
import { offeredExtensions, useLimitsQuery } from "@/lib/cases/limits";
import { formatBytes } from "@/lib/format";
import type { GmailAttachment, GmailMessage, GmailCaseImport } from "@/lib/gmail/api";
import { useImportGmailToCaseMutation } from "@/lib/gmail/queries";
import { useT } from "@/components/site/language-provider";

const extensionOf = (name: string) => (name.includes(".") ? name.split(".").pop()!.toLowerCase() : "");

function Option({
  checked,
  disabled,
  onChange,
  icon,
  title,
  detail,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
  icon: React.ReactNode;
  title: string;
  detail: string;
}) {
  return (
    <label className={`flex items-start gap-3 px-4 py-3 ${disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:bg-subtle"}`}>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 size-4 shrink-0 accent-ink"
      />
      <span className="mt-0.5 shrink-0 text-ink-2">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13.5px] text-ink">{title}</span>
        <span className="block text-[12px] leading-[1.45] text-ink-2">{detail}</span>
      </span>
    </label>
  );
}

/**
 * Adds the open email to the case (EPIC #982, #986/#987): the email itself as a PDF, and the
 * attachments the client ticks, each as its own document. Nothing is copied until "Add to case".
 * Pictures shown inside the email (logos, signatures) aren't offered; attachments of a type a
 * case can't take are shown but can't be ticked. Mount with a `key` per message.
 */
/** `suggestionId`: opened from an evidence suggestion ("Messages from your manager"), which the email then fills. */
export type StageEmail = (input: GmailCaseImport) => Promise<{ count: number }>;

export function AddToCasePanel({ caseId, message, suggestionId, onStage }: { caseId: string; message: GmailMessage; suggestionId?: string; onStage?: StageEmail }) {
  const { data: limits } = useLimitsQuery();
  const supported = new Set(offeredExtensions(limits));
  const files = message.attachments.filter((a) => !a.inline);
  const canAdd = (a: GmailAttachment) => supported.has(extensionOf(a.filename));

  const [includeEmail, setIncludeEmail] = useState(!onStage);
  // In proof review the client explicitly picks the email and any attachments.
  const [picked, setPicked] = useState<Set<string>>(() => new Set(onStage ? [] : files.filter(canAdd).map((a) => a.partId)));
  const importMutation = useImportGmailToCaseMutation(caseId);
  const staging = useMutation({ mutationFn: (input: GmailCaseImport) => onStage!(input) });
  const t = useT();

  const chosen = files.filter((a) => picked.has(a.partId) && canAdd(a));
  const count = (includeEmail ? 1 : 0) + chosen.length;

  const toggle = (partId: string, on: boolean) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (on) next.add(partId);
      else next.delete(partId);
      return next;
    });

  const add = () => (onStage ? staging : importMutation).mutate({ messageId: message.id, includeEmail, attachmentPartIds: chosen.map((a) => a.partId), missingEvidenceId: suggestionId });

  if (onStage && staging.isSuccess) return <p role="status">{t("Selected for review. Return to proof to add the items to your case.")}</p>;

  if (importMutation.isSuccess) {
    const added = importMutation.data.documents;
    return (
      <section className="flex flex-col gap-2 rounded-card border border-line bg-surface px-4 py-3.5">
        <p className="flex items-center gap-2 text-[13.5px] font-semibold text-ink">
          <CheckCircle2 size={16} aria-hidden className="shrink-0 text-success" />
          {added.length === 1 ? t("Added {n} document to this case", { n: 1 }) : t("Added {n} documents to this case", { n: added.length })}
        </p>
        <ul className="flex flex-col gap-0.5 pl-6 text-[12.5px] text-ink-2">
          {added.map((d) => (
            <li key={d.id} className="truncate">
              {d.name}
            </li>
          ))}
        </ul>
        <p className="pl-6 text-[12px] text-muted">{t("They’re in Documents now, and the AI can use them once they’ve been read.")}</p>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-0.5">
        <h4 className="text-[13px] font-semibold text-ink">{onStage ? t("Select for review") : t("Add to this case")}</h4>
        <p className="text-[12px] leading-[1.5] text-ink-2">{onStage ? t("Choose items to review before adding them to the case.") : t("Only what you tick is copied into the case, each as its own document.")}</p>
      </div>
      <div className="flex flex-col divide-y divide-line rounded-card border border-line bg-surface">
        <Option
          checked={includeEmail}
          onChange={setIncludeEmail}
          icon={<FileText size={14} aria-hidden />}
          title={t("The email, as a PDF")}
          detail={t("From, To, Cc, Bcc, date, subject and the full text")}
        />
        {files.map((a) => (
          <Option
            key={a.partId}
            checked={canAdd(a) && picked.has(a.partId)}
            disabled={!canAdd(a)}
            onChange={(on) => toggle(a.partId, on)}
            icon={<Paperclip size={14} aria-hidden />}
            title={a.filename}
            detail={canAdd(a) ? formatBytes(a.size) : `${formatBytes(a.size)} · ${t("This file type can’t be added to a case")}`}
          />
        ))}
      </div>
      {staging.error && <ErrorBox message={staging.error.message} />}
      {importMutation.error && <ErrorBox message={(importMutation.error as Error).message} />}
      <Button variant="dark" onClick={add} disabled={count === 0 || importMutation.isPending || staging.isPending} className="self-start">
        {onStage ? t("Select for review") : importMutation.isPending ? t("Adding…") : count === 0 ? t("Add to case") : t("Add {n} to case", { n: count })}
      </Button>
    </section>
  );
}
