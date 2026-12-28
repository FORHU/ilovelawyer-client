"use client";

import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSite } from "@/components/site/site-provider";
import { useT } from "@/components/site/language-provider";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api/fetch";
import { useSession } from "@/lib/auth/session";
import { addReference, editReference, listReferences, matchingReferences, type EvidenceReference } from "@/lib/cases/evidence-references";
import { sourceLabels } from "@/lib/documents/source-labels";
import { msg } from "@/lib/i18n/msg";
import type { CaseDocument } from "@/lib/types";

const status = {
  AWAITING_ORIGINAL: msg("Awaiting an original"), ATTACHED: msg("Original attached"), UNAVAILABLE: msg("Attached original unavailable"),
};
const inputStyle = "min-w-0 w-full rounded-lg border border-line-input bg-surface px-3 py-2 text-sm";
type Props = { caseId: string; documents: CaseDocument[]; query?: string };
type Editor = { mode: "new"; id: string } | { mode: "edit" | "attach"; row: EvidenceReference };

export function HeldEvidencePanel(props: Props) {
  const site = useSite();
  return site.code === "KR" ? <ReferenceList key={props.caseId} {...props} /> : null;
}

function ReferenceList({ caseId, documents, query }: Props) {
  const t = useT();
  const userId = useSession((s) => s.user?.id);
  const cache = useQueryClient();
  const key = ["client-evidence-references", userId, caseId] as const;
  const refs = useQuery({ queryKey: key, queryFn: () => listReferences(caseId), enabled: Boolean(userId) });
  const [editor, setEditor] = useState<Editor | null>(null);
  const [localQuery, setLocalQuery] = useState("");
  const showSearch = query === undefined || !documents.length;
  const search = query?.trim() || (showSearch ? localQuery : "");
  const matches = matchingReferences(refs.data ?? [], search);
  const documentsById = new Map(documents.map((d) => [d.id, d]));
  const finish = (saved: EvidenceReference) => {
    cache.setQueryData<EvidenceReference[]>(key, (old = []) => old.some((r) => r.id === saved.id)
      ? old.map((r) => r.id === saved.id ? saved : r) : [...old, saved]);
    setEditor(null);
    void cache.invalidateQueries({ queryKey: key });
  };
  return <section className="min-w-0 space-y-3 rounded-card border border-line bg-surface p-4" aria-label={t("Evidence held elsewhere")}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-semibold">{t("Evidence held elsewhere")}</h2>
      {!editor && <Button variant="soft" size="sm" onClick={() => setEditor({ mode: "new", id: crypto.randomUUID() })}>{t("Record an item")}</Button>}
    </div>
    {showSearch && Boolean(refs.data?.length) && <label className="block text-sm">{t("Search held items")}<input type="search" className={inputStyle} value={localQuery} onChange={(e) => setLocalQuery(e.target.value)} /></label>}
    {refs.isPending && <p role="status">{t("Loading…")}</p>}
    {refs.isError && <p role="alert">{t("Could not load held evidence.")} <Button variant="quiet" size="sm" onClick={() => void refs.refetch()}>{t("Try again")}</Button></p>}
    {!refs.isPending && !refs.isError && !matches.length && !editor && <p className="text-sm text-ink-2">{search.trim() ? t("No held items match.") : t("Record a paper receipt, a witness statement, or another item you cannot upload yet.")}</p>}
    {editor?.mode === "new" && <ReferenceForm caseId={caseId} documents={documents} editor={editor} onClose={() => setEditor(null)} onSaved={finish} />}
    <ul className="divide-y divide-line">
      {(editor && editor.mode !== "new" && !matches.some((r) => r.id === editor.row.id) ? [...matches, editor.row] : matches).map((row) => <li key={row.id} className="min-w-0 space-y-1 py-2">
        <h3 className="break-words font-medium">{row.label}</h3>
        <p className="text-sm text-ink-2">{t(status[row.state])}{row.documentId && documentsById.has(row.documentId) && ` · ${documentsById.get(row.documentId)?.name}`}</p>
        {row.heldBy && <p className="break-words text-sm">{t("Held by {holder}", { holder: row.heldBy })}</p>}
        {row.note && <p className="whitespace-pre-wrap break-words text-sm">{row.note}</p>}
        {editor && editor.mode !== "new" && editor.row.id === row.id && <ReferenceForm caseId={caseId} documents={documents} editor={editor} onClose={() => setEditor(null)} onSaved={finish} />}
        {!editor && <div className="flex flex-wrap gap-2">
          <Button variant="soft" size="sm" onClick={() => setEditor({ mode: "edit", row })}>{t("Edit item")}</Button>
          <Button variant="soft" size="sm" onClick={() => setEditor({ mode: "attach", row })}>{row.state === "ATTACHED" ? t("Change attached original") : t("Attach an original")}</Button>
        </div>}
      </li>)}
    </ul>
  </section>;
}

function ReferenceForm({ caseId, documents, editor, onClose, onSaved }: Props & {
  editor: Editor; onClose: () => void; onSaved: (saved: EvidenceReference) => void;
}) {
  const t = useT();
  const row = editor.mode === "new" ? null : editor.row;
  const [label, setLabel] = useState(row?.label ?? "");
  const [holder, setHolder] = useState(row?.heldBy ?? "");
  const [note, setNote] = useState(row?.note ?? "");
  const [documentId, setDocumentId] = useState(row?.documentId ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(false);
  const cache = useQueryClient();
  const userId = useSession((s) => s.user?.id);
  const labels = editor.mode === "attach" ? sourceLabels(t, documents.map((d) => ({
    kind: "DOCUMENT", documentId: d.id, documentName: d.name, page: null, messageId: null,
  })), new Map(documents.map((d) => [d.id, d]))) : [];
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving || conflict) return;
    setSaving(true);
    setError("");
    const fields = { label: label.trim(), heldBy: holder.trim() || null, note: note.trim() || null };
    try {
      const saved = editor.mode === "new" ? await addReference(caseId, editor.id, fields)
        : await editReference(caseId, editor.row, editor.mode === "attach" ? { documentId: documentId || null } : fields);
      onSaved(saved);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setConflict(true);
        setError(msg("This item changed. Close this form and reopen the latest version."));
        void cache.invalidateQueries({ queryKey: ["client-evidence-references", userId, caseId] });
      } else setError(msg("Could not save this item. Try again."));
    } finally { setSaving(false); }
  };
  return <form onSubmit={submit} className="space-y-3 rounded-xl bg-chip p-3">
    <fieldset disabled={saving || conflict} className="space-y-2">
      {editor.mode === "attach" ? <>
        <label className="block text-sm">{t("Original in this case")}<select className={inputStyle} value={documentId} onChange={(e) => setDocumentId(e.target.value)}>
          <option value="">{t("No attached original")}</option>
          {documents.map((d, i) => <option value={d.id} key={d.id}>{labels[i]}</option>)}
        </select></label>
        <p className="text-sm text-ink-2">{t("Choose a confirmed file. If it is still staged, finish adding your evidence first.")}</p>
      </> : <>
        <label className="block text-sm">{t("Item name")}<input className={inputStyle} required maxLength={240} value={label} onChange={(e) => setLabel(e.target.value)} /></label>
        <label className="block text-sm">{t("Who holds it? (optional)")}<input className={inputStyle} maxLength={500} value={holder} onChange={(e) => setHolder(e.target.value)} /></label>
        <label className="block text-sm">{t("Context (optional)")}<textarea className={inputStyle} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} /></label>
      </>}
      <Button type="submit" variant="dark" size="sm" disabled={editor.mode === "attach" ? documentId === (row?.documentId ?? "") : !label.trim()}>{t("Save item")}</Button>
    </fieldset>
    <Button variant="quiet" size="sm" disabled={saving} onClick={onClose}>{t("Close")}</Button>
    {error && <p role="alert" className="text-sm text-error">{t(error)}</p>}
  </form>;
}
