"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, FileText, MessageSquare, Network } from "lucide-react";
import { useT } from "@/components/site/language-provider";
import { useSession } from "@/lib/auth/session";
import { useOpenDocument } from "./document-row";
import type { CaseDocument } from "@/lib/types";
import { Modal } from "@/components/ui/modal";
import { conversationKeys, getIntakeMap, getIntakeSource, type IntakeMap } from "@/lib/cases/conversations";

export function CaseIntakeMap({ caseId, documents }: {
  caseId: string; documents: Pick<CaseDocument, "id" | "name">[];
}) {
  const t = useT();
  const userId = useSession((s) => s.user?.id);
  const map = useQuery({ queryKey: conversationKeys.map(userId, caseId), queryFn: () => getIntakeMap(caseId), enabled: !!userId, staleTime: 0 });
  const [selected, setSelected] = useState("");
  const [filter, setFilter] = useState("");
  const [selection, setOpened] = useState<IntakeMap["sources"][number] | null>(null);
  const opened = selection && map.data?.sources.find((s) =>
    s.nodeId === selection.nodeId && s.messageId === selection.messageId && s.documentId === selection.documentId
    && s.page === selection.page && s.quote === selection.quote);
  const opener = useOpenDocument(caseId, documents);
  function openDocument(id: string, page?: number) {
    setOpened(null);
    opener.open(id, page);
  }
  const filed = useQuery({
    queryKey: ["intake-source", userId, caseId, opened?.messageId],
    queryFn: () => getIntakeSource(caseId, opened!.messageId!),
    enabled: !!userId && !!opened?.messageId,
  });
  const nodes = map.isSuccess ? map.data.nodes : [];
  const matches = nodes.filter((node) => `${node.label} ${node.kind}`.toLocaleLowerCase().includes(filter.trim().toLocaleLowerCase()));
  const active = matches.find((node) => node.id === selected) ?? matches[0];
  const related = map.data?.edges.filter((edge) => edge.from === active?.id || edge.to === active?.id) ?? [];
  const sources = map.data?.sources.filter((source) => source.nodeId === active?.id) ?? [];
  const byId = new Map(nodes.map((node) => [node.id, node]));
  return (
    <section className="min-h-0 flex-1 overflow-y-auto p-4 md:p-8">
      <div className="mx-auto max-w-5xl">
        <h2 className="flex items-center gap-2 font-display text-2xl"><Network size={22} className="text-gold" />{t("Case map")}</h2>
        {map.isPending && <p role="status" className="mt-4">{t("Loading…")}</p>}
        {map.error && <p role="alert" className="mt-4">{map.error.message} <button type="button" className="underline" onClick={() => void map.refetch()}>{t("Try again")}</button></p>}
        {map.isSuccess && !nodes.length && <p className="mt-4 text-ink-2">{t("Details and their sources will appear here as your case develops.")}</p>}
        {!!nodes.length && <div className="mt-4 grid gap-5 md:grid-cols-[minmax(12rem,1fr)_2fr]">
          <div className="min-w-0">
            <input type="search" aria-label={t("Search case map")} placeholder={t("Search case map")} value={filter} onChange={(e) => setFilter(e.target.value)}
              className="h-11 w-full rounded-full border border-line-input bg-surface px-4 text-base" />
            <ul className="mt-2 max-h-44 overflow-y-auto rounded-input border border-line md:max-h-[55vh]">
              {matches.map((node) => <li key={node.id}><button type="button" aria-pressed={active?.id === node.id}
                className="min-h-11 w-full border-b border-line px-3 py-2 text-left text-sm aria-pressed:bg-subtle aria-pressed:font-semibold" onClick={() => setSelected(node.id)}>{node.label}</button></li>)}
              {!matches.length && <li className="p-3 text-muted">{t("No matching details.")}</li>}
            </ul>
          </div>
          {active && <div className="min-w-0 rounded-card border border-line p-4 md:p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">{t(active.kind.replaceAll("_", " "))}</p>
            <h3 className="mt-1 break-words font-display text-xl">{active.label}</h3>
            {!!related.length && <ul className="mt-3 space-y-1">
              {related.map((edge, i) => {
                const outward = edge.from === active.id;
                const other = byId.get(outward ? edge.to : edge.from);
                if (!other) return null;
                const Direction = outward ? ArrowDown : ArrowUp;
                return <li key={i}><button type="button" className="flex w-full items-center gap-2 rounded-input px-2 py-2 text-left hover:bg-subtle"
                  onClick={() => { setFilter(""); setSelected(other.id); }}>
                  <Direction size={15} className="shrink-0 text-gold" aria-hidden /><span className="min-w-0 break-words"><span className="block text-xs text-muted">{edge.label}</span>{other.label}</span>
                </button></li>;
              })}
            </ul>}
            {!!sources.length && <div className="mt-4 border-t border-line pt-3"><h4 className="text-sm font-semibold">{t("Sources")}</h4>
              <ol className="mt-2 space-y-3">{sources.map((source, i) => <li key={i} className="text-sm">
                {source.quote && <blockquote className="mb-1 whitespace-pre-wrap break-words border-l-2 border-gold pl-2 text-ink-2">{source.quote}</blockquote>}
                <div className="flex flex-wrap items-center gap-x-4">
                  {source.messageId && <button type="button" onClick={() => setOpened(source)} className="flex min-h-10 items-center gap-1 underline"><MessageSquare size={14} />{t("Open message")}</button>}
                  {source.documentId && <button type="button" onClick={() => source.quote ? setOpened(source) : openDocument(source.documentId!)} className="flex min-h-10 items-center gap-1 underline"><FileText size={14} />{source.quote ? t("Open passage") : t("Open document")}</button>}
                  {source.page != null && <span className="text-muted">{t("Page {page}", { page: source.page })}</span>}
                </div>
              </li>)}</ol>
            </div>}
          </div>}
        </div>}
      </div>
      <Modal open={!!opened} onClose={() => setOpened(null)} title={t("Where this came from")}>
        {opened?.messageId && (filed.isFetching || filed.isPending ? <p role="status">{t("Loading…")}</p>
          : filed.isError ? <p role="alert">{filed.error.message} <button type="button" className="underline" onClick={() => void filed.refetch()}>{t("Try again")}</button></p>
          : <>
            <p className="whitespace-pre-wrap break-words">{filed.data.text}</p>
            {filed.data.documentIds.map((id) => <button key={id} type="button" className="min-h-10 text-left underline" onClick={() => openDocument(id)}>{byId.get(id)?.label ?? t("Open document")}</button>)}
          </>)}
        {opened?.documentId && <>
          <p>{byId.get(opened.documentId)?.label} {opened.page != null && t("Page {page}", { page: opened.page })}</p>
          <blockquote className="whitespace-pre-wrap break-words border-l-2 border-gold pl-3">{opened.quote}</blockquote>
          <button type="button" className="min-h-10 text-left underline" onClick={() => openDocument(opened.documentId!, opened.page)}>{t("Open document")}</button>
        </>}
      </Modal>
      {opener.failure && <p role="alert" className="mt-2 text-sm text-error">{opener.failure.message}</p>}
      {opener.modal}
    </section>
  );
}
