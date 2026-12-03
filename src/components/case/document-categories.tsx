"use client";

import { useId, useState, type ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useT } from "@/components/site/language-provider";
import { apiFetch } from "@/lib/api/fetch";
import { useSession } from "@/lib/auth/session";
import { caseKeys } from "@/lib/cases/queries";
import type { Case, CaseDocument } from "@/lib/types";

export function useCategorySelection(caseId: string, documents: CaseDocument[]) {
  const [active, setActive] = useState(false);
  const [ids, setIds] = useState<Set<string>>(new Set());
  const [selectionCase, setSelectionCase] = useState(caseId);
  if (selectionCase !== caseId) {
    setSelectionCase(caseId);
    setActive(false);
    setIds(new Set());
  }
  const selected = new Set(documents.filter((doc) => ids.has(doc.id)).map((doc) => doc.id));
  function change(items: string[], checked: boolean) {
    setIds((previous) => {
      const next = new Set(previous);
      for (const id of items) {
        if (checked) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }
  function close() {
    setIds(new Set());
    setActive(false);
  }
  return { active, selected, change, close, start: () => setActive(true) };
}

type Selection = ReturnType<typeof useCategorySelection>;

export function CategorySelectionRow({ selection, doc, children }: { selection: Selection; doc: CaseDocument; children: ReactNode }) {
  const t = useT();
  if (!selection.active) return children;
  return (
    <div className="flex items-center">
      <label className="flex size-11 shrink-0 cursor-pointer items-center justify-center">
        <input type="checkbox" checked={selection.selected.has(doc.id)} aria-label={t("Select {name}", { name: doc.name })}
          onChange={(event) => selection.change([doc.id], event.target.checked)} />
      </label>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

export function DocumentCategories({ caseId, documents, matches, selection, categoryFilter, onFilter }: {
  caseId: string; documents: CaseDocument[]; matches: CaseDocument[]; selection: Selection;
  categoryFilter: string; onFilter: (category: string) => void;
}) {
  const t = useT();
  const listId = useId();
  const [value, setValue] = useState("");
  const [feedback, setFeedback] = useState("");
  const userId = useSession((state) => state.user?.id);
  const cache = useQueryClient();
  const mutation = useMutation({
    mutationFn: (input: { documentIds: string[]; category: string }) => apiFetch<{ category: string; count: number }>(
      `/api/client/cases/${caseId}/documents/category`, { method: "PATCH", body: JSON.stringify(input) },
    ),
    onSuccess: (result, input) => {
      const changed = new Set(input.documentIds);
      const detail = caseKeys.detail(userId, caseId);
      cache.setQueryData<Case>(detail, (previous) => previous && ({ ...previous, documents: previous.documents.map((doc) =>
        changed.has(doc.id) ? { ...doc, category: result.category } : doc) }));
      void cache.invalidateQueries({ queryKey: detail });
      void cache.invalidateQueries({ queryKey: caseKeys.list(userId) });
      setFeedback(t("Updated category for {n} documents", { n: result.count }));
      setValue("");
      selection.close();
    },
  });
  const categories = [...new Set(documents.map((doc) => doc.category).filter((label): label is string => !!label))].sort((a, b) => a.localeCompare(b));
  const allChecked = matches.length > 0 && matches.every((doc) => selection.selected.has(doc.id));
  return (
    <div className="flex flex-col items-start gap-2 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label={t("Filter by category")} value={categoryFilter} onChange={(event) => onFilter(event.target.value)}
          className="min-h-11 max-w-full rounded-full border border-line-input bg-surface px-3">
          <option value="">{t("All categories")}</option>
          {categories.map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
        {!selection.active && <button type="button" className="min-h-11 rounded-full border border-line-input px-3" onClick={() => {
          mutation.reset(); setFeedback(""); selection.start();
        }}>{t("Categorize documents")}</button>}
      </div>
      {selection.active && <fieldset disabled={mutation.isPending} className="flex w-full flex-wrap items-center gap-3 rounded-card border border-line p-3">
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" disabled={!matches.length} checked={allChecked} onChange={(event) => selection.change(matches.map((doc) => doc.id), event.target.checked)} />
          {t("Select all {n} matching documents", { n: matches.length })}
        </label>
        <span role="status">{t("{n} selected", { n: selection.selected.size })}</span>
        <label className="flex flex-wrap items-center gap-2">{t("Category")}
          <input value={value} list={listId} maxLength={200} onChange={(event) => setValue(event.target.value)}
            className="min-h-11 min-w-0 max-w-full rounded-input border border-line-input bg-surface px-3" />
        </label>
        <datalist id={listId}>{categories.map((name) => <option key={name} value={name} />)}</datalist>
        <button type="button" className="min-h-11 rounded-full bg-ink px-4 text-white disabled:opacity-50"
          disabled={!value.trim() || !selection.selected.size} onClick={() => mutation.mutate({ documentIds: [...selection.selected], category: value.trim() })}>{t("Apply category")}</button>
        <button type="button" className="min-h-11 px-2" onClick={() => { selection.close(); setValue(""); }}>{t("Cancel")}</button>
      </fieldset>}
      {selection.active && mutation.isError && <p role="alert">{t("Could not update the selected documents. Refresh and try again.")}</p>}
      {feedback && <p role="status">{feedback}</p>}
    </div>
  );
}
