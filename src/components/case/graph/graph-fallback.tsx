"use client";

import { useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { useT } from "@/components/site/language-provider";
import type { DocumentGraph } from "@/lib/documents/graph";
import { fallbackSections } from "@/lib/documents/webgl";
import { ConnectionList } from "./connection-list";

function FallbackItem({
  caseId,
  documentId,
  name,
  isDocument,
  onOpenDocument,
}: {
  caseId: string;
  documentId: string;
  name: string;
  /** A document has a file to open and links to list; a date or a missing item on the case map has neither. */
  isDocument: boolean;
  onOpenDocument: (documentId: string) => void;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  if (!isDocument) {
    return (
      <li className="flex min-h-11 items-center rounded-lg border border-line bg-surface px-3 py-2 text-sm">
        <span className="truncate">{name}</span>
      </li>
    );
  }
  return (
    <li className="rounded-lg border border-line bg-surface">
      <div className="flex items-center gap-2 px-3 py-2">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left text-sm font-medium focus-visible:outline-2"
        >
          <ChevronDown aria-hidden className={`size-4 shrink-0 transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`} />
          <span className="truncate">{name}</span>
        </button>
        <button
          type="button"
          onClick={() => onOpenDocument(documentId)}
          className="h-9 shrink-0 rounded-full border border-line px-3 text-sm hover:bg-subtle focus-visible:outline-2"
        >
          {t("Open")}
        </button>
      </div>
      {/* Mounted only when open, so a long case doesn't load every document's links at once. */}
      {open && (
        <div className="border-t border-line px-3 py-3">
          <ConnectionList caseId={caseId} documentId={documentId} documentName={name} onOpenDocument={onOpenDocument} />
        </div>
      )}
    </li>
  );
}

/** Shown in place of the map when the browser can't draw it: the documents, and how they connect. */
export function GraphFallback({
  caseId,
  graph,
  groups,
  isDocument,
  onOpenDocument,
}: {
  caseId: string;
  graph: DocumentGraph;
  /** The groups when grouped, in order, with their names already translated. */
  groups?: readonly { key: string; label: string; documentIds: readonly string[] }[] | null;
  /** Whether a row is a document; every row is when not given. */
  isDocument?: (id: string) => boolean;
  onOpenDocument: (documentId: string) => void;
}) {
  const t = useT();
  const sections = useMemo(() => fallbackSections(graph, groups), [graph, groups]);
  const names = useMemo(() => new Map(graph.nodes.map((n) => [n.key, n.attributes.name])), [graph]);
  return (
    <div className="min-h-105 flex-1 overflow-y-auto border-t border-line bg-graph-stage px-4 py-5">
      <p role="status" className="mx-auto mb-4 max-w-2xl text-sm text-ink-2">
        {t("The map can't be drawn in this browser, so here are your documents and how they connect.")}
      </p>
      <div className="mx-auto max-w-2xl space-y-5">
        {sections.map((section) => (
          <section key={section.key} aria-label={section.label ?? undefined}>
            {section.label && <h3 className="mb-2 font-display text-base">{section.label}</h3>}
            <ul className="space-y-2">
              {section.ids.map((id) => (
                <FallbackItem
                  key={id}
                  caseId={caseId}
                  documentId={id}
                  name={names.get(id) ?? ""}
                  isDocument={isDocument ? isDocument(id) : true}
                  onOpenDocument={onOpenDocument}
                />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
