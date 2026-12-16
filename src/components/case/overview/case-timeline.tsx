"use client";

import { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { useT } from "@/components/site/language-provider";
import { useSession } from "@/lib/auth/session";
import { listReferences, type EvidenceReference } from "@/lib/cases/evidence-references";
import { getTimeline, initialFields, timelineEventsKey, intakeSuggestions, linkKey, type EventEditor, type SavedEvent } from "@/lib/cases/timeline-events";
import { sourceLabels } from "@/lib/documents/source-labels";
import { formatEventDate } from "@/lib/format";
import type { Case, IntakeEvent, IntakeSource } from "@/lib/types";
import { SourceBadge } from "./source-badge";
import { TimelineEditor, type SourceChoice } from "./timeline-editor";

const sourceClass = "inline-flex min-h-11 items-center text-left text-sm text-gold underline underline-offset-2";

export function CaseTimeline({ c, generated, onOpenDocument, onOpenChat }: {
  c: Case; generated: IntakeEvent[]; onOpenDocument: (id: string) => void; onOpenChat: () => void;
}) {
  const t = useT();
  const user = useSession(s => s.user?.id);
  const cache = useQueryClient();
  const key = timelineEventsKey(user, c.id);
  const events = useQuery({ queryKey: key, queryFn: () => getTimeline(c.id), enabled: Boolean(user) });
  const refs = useQuery({ queryKey: ["client-evidence-references", user, c.id], queryFn: () => listReferences(c.id), enabled: Boolean(user) });
  const [editor, setEditor] = useState<EventEditor | null>(null);
  const [detail, setDetail] = useState<{ eventId: string; itemId: string } | null>(null);
  const invoked = useRef<HTMLElement | null>(null);
  const editTrigger = useRef<HTMLElement | null>(null);
  const docs = useMemo(() => new Map(c.documents.map(d => [d.id, d])), [c.documents]);
  const choices = useMemo(() => {
    const sources: IntakeSource[] = c.documents.map(d => ({ kind: "DOCUMENT", documentId: d.id, documentName: d.name, page: null, messageId: null }));
    const labels = sourceLabels(t, sources, docs);
    const items: SourceChoice[] = c.documents.map((d, i) => ({ kind: "DOCUMENT", itemId: d.id, label: labels[i], search: [labels[i], d.name, d.note, d.category].join(" ").toLowerCase() }));
    const references = refs.data ?? [];
    for (const r of references) {
      const label = references.some(other => other.id !== r.id && other.label === r.label) ? `${r.label} · ${r.heldBy ?? ""} · ${r.id}` : r.label;
      items.push({ kind: "REFERENCE", itemId: r.id, label, search: [label, r.heldBy, r.note].join(" ").toLowerCase() });
    }
    return items;
  }, [c.documents, docs, refs.data, t]);
  const byKey = new Map(choices.map(x => [linkKey(x), x]));
  const held = new Map(refs.data?.map(r => [r.id, r]));
  const saved = events.data ?? [];
  const suggestions = intakeSuggestions(generated, saved);
  function edit(next: EventEditor, button: HTMLElement) {
    editTrigger.current = button; setEditor(next); setDetail(null);
  }
  function cancel() { setEditor(null); requestAnimationFrame(() => editTrigger.current?.focus()); }
  function finish(row: SavedEvent) {
    cache.setQueryData<SavedEvent[]>(key, (old = []) => old.some(item => item.id === row.id) ? old.map(item => item.id === row.id ? row : item) : [...old, row]);
    setEditor(null); void cache.invalidateQueries({ queryKey: key });
    requestAnimationFrame(() => document.getElementById(`timeline-event-${row.id}`)?.focus());
  }
  function closeDetail() { setDetail(null); requestAnimationFrame(() => invoked.current?.focus()); }
  return <section aria-label={t("Case timeline")} className="min-w-0 space-y-4 rounded-card border border-line bg-surface p-4 md:p-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="font-display text-xl">{t("Case timeline")}</h3>
      {!editor && <Button size="sm" variant="soft" onClick={e => edit({ id: crypto.randomUUID(), fields: initialFields() }, e.currentTarget)}>{t("Add event")}</Button>}
    </div>
    {events.isError && <p role="alert">{t("Could not load saved events.")} <Button size="sm" variant="quiet" onClick={() => void events.refetch()}>{t("Try again")}</Button></p>}
    {refs.isError && <p role="alert">{t("Could not load held evidence.")} <Button size="sm" variant="quiet" onClick={() => void refs.refetch()}>{t("Try again")}</Button></p>}
    {editor && <TimelineEditor key={editor.id} caseId={c.id} editor={editor} choices={choices} onSaved={finish} onCancel={cancel} onReload={() => { cancel(); void events.refetch(); }} />}
    {events.isPending && <p role="status" className="text-sm text-ink-2">{t("Loading…")}</p>}
    {saved.length > 0 && <ol className="space-y-4 border-l border-line pl-4">{saved.map(row => <li key={row.id} id={`timeline-event-${row.id}`} tabIndex={-1} className="min-w-0 space-y-1 break-words">
      <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="font-medium">{row.title}</h4>
        {!editor && <Button size="sm" variant="quiet" onClick={e => edit({ id: row.id, fields: row, revision: row.revision }, e.currentTarget)}>{t("Edit event")}</Button>}</div>
      <p className="text-sm text-ink-2">{row.date ? formatEventDate(row.date, row.datePrecision) : t("Unknown date")}{row.approximate && <> · {t("Approximate date")}</>}{row.disputed && <> · {t("Disputed date")}</>}</p>
      {row.people.length > 0 && <p className="text-sm">{t("People involved")} · {row.people.join(", ")}</p>}
      {row.explanation && <p className="whitespace-pre-wrap text-sm">{row.explanation}</p>}
      {row.links.length > 0 && <ul aria-label={t("Linked evidence")} className="flex flex-wrap gap-x-4">{row.links.map(link => {
        const choice = byKey.get(linkKey(link));
        return <li key={linkKey(link)}>{choice ? <button type="button" className={sourceClass} onClick={e => {
          if (link.kind === "DOCUMENT") { e.currentTarget.focus(); onOpenDocument(link.itemId); }
          else { invoked.current = e.currentTarget; setDetail({ eventId: row.id, itemId: link.itemId }); }
        }}>{choice.label}</button> : <span className="text-sm text-ink-2">{t("Unavailable evidence")}</span>}</li>;
      })}</ul>}
      {detail?.eventId === row.id && held.get(detail.itemId) && <HeldDetails item={held.get(detail.itemId)!} open={onOpenDocument} close={closeDetail} />}
    </li>)}</ol>}
    {suggestions.length > 0 && <div><h4 className="text-sm font-semibold">{t("Suggested timeline events")}</h4><ul className="divide-y divide-line">{suggestions.map(({ item, unique }, i) => <li key={`${item.id}-${i}`} className="py-2">
      <p>{item.text}</p>{item.date && <p className="text-sm text-ink-2">{formatEventDate(item.date, item.datePrecision)}</p>}
      <SourceBadge sources={item.sources} documents={docs} onOpenChat={onOpenChat} onOpenDocument={onOpenDocument} />
      {!editor && <Button size="sm" variant="quiet" onClick={e => edit({ id: crypto.randomUUID(), fields: initialFields(item, c.documents), ...(unique ? { intakeItemId: item.id } : {}) }, e.currentTarget)}>{unique ? t("Review and save event") : t("Create a separate event")}</Button>}
    </li>)}</ul></div>}
  </section>;
}

function HeldDetails({ item, open, close }: { item: EvidenceReference; open: (id: string) => void; close: () => void }) {
  const t = useT();
  return <div className="rounded-input border border-line bg-subtle p-3 text-sm" onKeyDown={e => { if (e.key === "Escape") close(); }}>
    <h5 className="font-medium">{item.label}</h5>{item.heldBy && <p>{t("Held by {name}", { name: item.heldBy })}</p>}{item.note && <p className="whitespace-pre-wrap">{item.note}</p>}
    {item.state === "ATTACHED" && item.documentId ? <button className={sourceClass} onClick={e => { e.currentTarget.focus(); open(item.documentId!); }}>{t("Open original")}</button> : <p>{item.state === "UNAVAILABLE" ? t("Attached original unavailable") : t("Awaiting an original")}</p>}
    <Button autoFocus size="sm" variant="quiet" onClick={close}>{t("Back to event")}</Button>
  </div>;
}
