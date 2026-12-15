"use client";

import { useState, type ReactNode } from "react";
import { FileText } from "lucide-react";
import { useT } from "@/components/site/language-provider";
import { Button } from "@/components/ui/button";
import { useCasesQuery } from "@/lib/cases/queries";
import { cn } from "@/lib/cn";
import type { ConversationDocument, ConversationMessage, Filing } from "@/lib/cases/conversations";

function FilingChoices({ turnId, caseId, disabled, onFile }: {
  turnId: string; caseId: string | null; disabled: boolean; onFile: (choice: Filing) => void;
}) {
  const t = useT();
  const cases = useCasesQuery();
  const others = cases.data?.filter((c) => c.id !== caseId) ?? [];
  return (
    <fieldset disabled={disabled} className="mt-3 rounded-input border border-line bg-surface px-3 pb-3">
      <legend className="px-1 text-sm font-medium">{t("Where should this go?")}</legend>
      <div className="flex flex-wrap gap-2">
        {caseId && <Button variant="soft" size="sm" onClick={() => onFile({ turnId, destination: "current" })}>{t("This case")}</Button>}
        <Button variant="soft" size="sm" onClick={() => onFile({ turnId, destination: "new" })}>{t("New case")}</Button>
        <Button variant="soft" size="sm" onClick={() => onFile({ turnId, destination: "unfiled" })}>{t("Keep unfiled")}</Button>
        {!!others.length && <select value="" aria-label={t("Another case")} className="max-w-full rounded-full border border-line-input bg-surface px-3 py-2 text-sm"
          onChange={(e) => e.target.value && onFile({ turnId, destination: "existing", caseId: e.target.value })}>
          <option value="">{t("Another case")}</option>
          {others.map((c) => <option value={c.id} key={c.id}>{c.title}</option>)}
        </select>}
      </div>
    </fieldset>
  );
}

function ReplyDraft({ draft, disabled, onSave }: { draft: string; disabled: boolean; onSave: (draft: string) => Promise<boolean> }) {
  const t = useT();
  const [edit, setEdit] = useState<string | null>(null);
  return (
    <div className="mt-3 rounded-input border border-line bg-surface p-4">
      <label className="block text-sm font-semibold">{t("Draft")}
        {edit !== null && <textarea className="mt-2 min-h-40 w-full rounded border border-line-input bg-surface p-2 text-base font-normal" disabled={disabled} value={edit} onChange={(e) => setEdit(e.target.value)} />}
      </label>
      {edit === null ? <>
        <p className="my-3 whitespace-pre-wrap break-words text-sm">{draft}</p>
        <Button variant="soft" size="sm" disabled={disabled} onClick={() => setEdit(draft)}>{t("Edit draft")}</Button>
      </> : <div className="mt-2 flex gap-2">
        <Button variant="dark" size="sm" disabled={disabled || !edit.trim()} onClick={async () => { if (await onSave(edit)) setEdit(null); }}>{t("Save")}</Button>
        <Button variant="quiet" size="sm" disabled={disabled} onClick={() => setEdit(null)}>{t("Cancel")}</Button>
      </div>}
    </div>
  );
}

export function ThreadMessage({ message, documents, caseId, disabled, retryReply, onFile, onSaveDraft }: {
  message: ConversationMessage; documents: Map<string, ConversationDocument>; caseId: string | null;
  retryReply?: ReactNode; disabled: boolean; onFile: (choice: Filing) => void; onSaveDraft: (draft: string) => Promise<boolean>;
}) {
  const t = useT();
  const user = message.role === "user";
  return (
    <article id={`conversation-message-${message.id}`} tabIndex={-1} className={cn("min-w-0 max-w-[94%] rounded-card px-4 py-3 focus-visible:outline-gold md:max-w-[86%]", user ? "ml-auto bg-subtle" : "mr-auto")}>
      <p className="mb-1 text-xs font-semibold text-muted">{user ? t("You") : t("ilovelawyer AI")}</p>
      {message.text && <p className="whitespace-pre-wrap break-words leading-relaxed">{message.text}</p>}
      {message.documentIds.map((id) => {
        const doc = documents.get(id);
        if (!doc) return null;
        return <div key={id} className="mt-2 flex max-w-full items-center gap-2 rounded-input border border-line bg-surface px-3 py-2 text-sm">
          <FileText size={16} className="shrink-0 text-gold" aria-hidden /><span className="break-all">{doc.name}</span>
          <span className="ml-auto text-xs text-muted">{doc.ragStatus === "READY" ? t("Ready") : doc.ragStatus === "FAILED" ? t("Couldn’t read file") : t("Processing")}</span>
        </div>;
      })}
      {retryReply && <div className="mt-2">{retryReply}</div>}
      {message.draft != null && <ReplyDraft draft={message.draft} disabled={disabled} onSave={onSaveDraft} />}
      {message.filingPending && <FilingChoices turnId={message.id} caseId={caseId} disabled={disabled} onFile={onFile} />}
    </article>
  );
}
