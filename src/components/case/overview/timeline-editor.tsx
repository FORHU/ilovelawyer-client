"use client";

import { useState } from "react";
import { useT } from "@/components/site/language-provider";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api/fetch";
import { linkKey, saveEvent, type DatePrecision, type EventEditor, type EventLink, type SavedEvent } from "@/lib/cases/timeline-events";

export interface SourceChoice extends EventLink { label: string; search: string }
const input = "mt-1 block min-h-11 w-full rounded-input border border-line-input bg-surface px-3 py-2 text-sm";

export function TimelineEditor({ caseId, editor, choices, onSaved, onCancel, onReload }: {
  caseId: string; editor: EventEditor; choices: SourceChoice[]; onSaved: (row: SavedEvent) => void; onCancel: () => void; onReload: () => void;
}) {
  const t = useT();
  const [fields, setFields] = useState(editor.fields);
  const [people, setPeople] = useState(editor.fields.people.join("\n"));
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(25);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(false);
  const selected = new Set(fields.links.map(linkKey));
  const linked = fields.links.map(link => choices.find(item => linkKey(item) === linkKey(link)) ?? { ...link, label: t("Unavailable evidence"), search: "" });
  const needle = query.trim().toLowerCase();
  const matches = choices.filter(choice => !selected.has(linkKey(choice)) && choice.search.includes(needle));
  function toggle(link: EventLink, checked: boolean) {
    setFields(current => ({ ...current, links: checked ? [...current.links, { kind: link.kind, itemId: link.itemId }] : current.links.filter(x => linkKey(x) !== linkKey(link)) }));
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (saving || conflict) return;
    setError(""); setSaving(true);
    try {
      onSaved(await saveEvent(caseId, editor, { ...fields, title: fields.title.trim(), explanation: fields.explanation?.trim() || null,
        people: [...new Set(people.split("\n").map(name => name.trim()).filter(Boolean))], date: fields.datePrecision === "UNKNOWN" ? null : fields.date }));
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 409) {
        setConflict(true); setError(t("This event changed. Reload the saved event before editing again."));
      } else setError(reason instanceof Error ? reason.message : t("Could not save this event."));
    } finally { setSaving(false); }
  }
  return <form onSubmit={submit} className="rounded-card border border-line bg-subtle p-4">
    <fieldset disabled={saving} className="min-w-0 space-y-3">
      <label className="block text-sm font-medium">{t("Event title")}<input autoFocus required maxLength={500} className={input} value={fields.title} onChange={e => setFields({ ...fields, title: e.target.value })} /></label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">{t("Date precision")}<select className={input} value={fields.datePrecision} onChange={e => {
          const precision = e.target.value as DatePrecision;
          const length = { DAY: 10, MONTH: 7, YEAR: 4, UNKNOWN: 0 }[precision];
          setFields({ ...fields, datePrecision: precision, date: fields.date?.slice(0, length) || null, approximate: precision === "UNKNOWN" ? false : fields.approximate });
        }}>
          <option value="UNKNOWN">{t("Unknown date")}</option><option value="DAY">{t("Day")}</option><option value="MONTH">{t("Month")}</option><option value="YEAR">{t("Year")}</option>
        </select></label>
        {fields.datePrecision !== "UNKNOWN" && <label className="block text-sm">{t("Event date")}<input required type={fields.datePrecision === "DAY" ? "date" : fields.datePrecision === "MONTH" ? "month" : "text"} pattern={fields.datePrecision === "YEAR" ? "[0-9]{4}" : undefined} className={input} value={fields.date ?? ""} onChange={e => setFields({ ...fields, date: e.target.value || null })} /></label>}
      </div>
      <div className="flex flex-wrap gap-4 text-sm">
        {fields.datePrecision !== "UNKNOWN" && <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={fields.approximate} onChange={e => setFields({ ...fields, approximate: e.target.checked })} />{t("Approximate date")}</label>}
        <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={fields.disputed} onChange={e => setFields({ ...fields, disputed: e.target.checked })} />{t("Disputed date")}</label>
      </div>
      <label className="block text-sm">{t("People involved")}<textarea className={input} rows={2} placeholder={t("One person per line")} value={people} onChange={e => setPeople(e.target.value)} /></label>
      <label className="block text-sm">{t("Your explanation")}<textarea className={input} rows={3} maxLength={5000} value={fields.explanation ?? ""} onChange={e => setFields({ ...fields, explanation: e.target.value })} /></label>
      <fieldset className="min-w-0"><legend className="font-medium">{t("Linked evidence")}</legend>
        <label className="block text-sm">{t("Search evidence")}<input type="search" className={input} value={query} onChange={e => { setQuery(e.target.value); setLimit(25); }} /></label>
        <div className="my-2 max-h-60 overflow-y-auto rounded-input border border-line bg-surface px-2">
          {[...linked, ...matches.slice(0, limit)].map(choice => <label key={linkKey(choice)} className="flex min-h-11 items-center gap-2 break-words text-sm"><input type="checkbox" checked={selected.has(linkKey(choice))} onChange={e => toggle(choice, e.target.checked)} />{choice.label}</label>)}
          {matches.length > limit && <Button type="button" size="sm" variant="quiet" onClick={() => setLimit(limit + 25)}>{t("Show more evidence")}</Button>}
        </div>
      </fieldset>
      {error && <p role="alert" className="text-sm text-error">{error}</p>}
      <div className="flex flex-wrap gap-2"><Button type="submit" variant="dark" disabled={conflict || !fields.title.trim()}>{t("Save event")}</Button>
      {conflict && <Button type="button" variant="soft" onClick={onReload}>{t("Reload saved event")}</Button>}
      <Button type="button" variant="quiet" onClick={onCancel}>{t("Cancel")}</Button></div>
    </fieldset>
  </form>;
}
