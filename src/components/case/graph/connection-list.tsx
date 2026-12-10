"use client";

import { useState } from "react";
import { ChevronDown, EyeOff, Loader2 } from "lucide-react";
import { useT } from "@/components/site/language-provider";
import {
  evidenceNames,
  isGraphDisabled,
  useConnectionsQuery,
  useHideLinkMutation,
  type DocumentConnection,
  type LinkEvidence,
  type LinkKind,
} from "@/lib/documents/graph";
import { linkKindLabel, linkReason } from "./labels";

/** Where a quote comes from: this document or the other one, and its page when known. */
function QuoteSource({ evidence, here, other }: { evidence: LinkEvidence; here: string; other: DocumentConnection["document"] }) {
  const t = useT();
  const name = evidence.documentId === other.id ? other.name : here;
  return (
    <span className="mt-1 block truncate text-xs text-ink-2">
      {evidence.page != null ? t("{name}, page {page}", { name, page: String(evidence.page) }) : name}
    </span>
  );
}

/** Kinds the names behind them explain ("KRW 10,000,000, David Kim"); the others say it all in the chip. */
const NAMED_KINDS: LinkKind[] = ["SHARES_ENTITY", "REFERENCES", "SAME_EVENT"];

/** How strongly two documents are tied, as a short bar. */
function Strength({ value }: { value: number }) {
  const t = useT();
  const percent = Math.round(Math.max(0, Math.min(1, value)) * 100);
  return (
    <span className="flex items-center gap-1.5" title={t("Link strength {percent}%", { percent: String(percent) })}>
      <span className="sr-only">{t("Link strength {percent}%", { percent: String(percent) })}</span>
      <span aria-hidden className="h-1 w-10 overflow-hidden rounded-full bg-line">
        <span className="block h-full rounded-full bg-gold" style={{ width: `${Math.max(8, percent)}%` }} />
      </span>
    </span>
  );
}

function ConnectionItem({
  caseId,
  documentName,
  connection,
  dotColor,
  onOpenDocument,
}: {
  caseId: string;
  documentName: string;
  connection: DocumentConnection;
  dotColor?: string;
  onOpenDocument?: (documentId: string) => void;
}) {
  const t = useT();
  const hide = useHideLinkMutation(caseId);
  const [hiding, setHiding] = useState(false);
  const [showQuotes, setShowQuotes] = useState(false);
  const quotes = connection.links.flatMap((link) => link.evidence ?? []);
  const kinds = [...new Set(connection.links.map((link) => link.kind))];
  const named = connection.links
    .filter((link) => NAMED_KINDS.includes(link.kind))
    .filter((link) => evidenceNames(link.evidence).length > 0)
    .map((link) => ({ id: link.id, text: linkReason(t, link.kind, link.evidence) }));

  async function hideAll() {
    setHiding(true);
    try {
      for (const link of connection.links) await hide.mutateAsync(link.id);
    } finally {
      setHiding(false);
    }
  }

  const title = (
    <span className="flex min-w-0 items-center gap-2">
      <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: dotColor || "var(--color-muted)" }} />
      <span className="truncate font-medium">{connection.document.name}</span>
    </span>
  );

  return (
    <li className="group rounded-lg border border-line bg-surface p-3 transition-colors hover:border-line-input">
      <div className="flex items-start gap-2">
        {onOpenDocument ? (
          <button
            type="button"
            className="min-h-8 min-w-0 flex-1 text-left hover:underline focus-visible:underline"
            title={connection.document.name}
            onClick={() => onOpenDocument(connection.document.id)}
          >
            {title}
          </button>
        ) : (
          <p className="min-h-8 min-w-0 flex-1 content-center" title={connection.document.name}>
            {title}
          </p>
        )}
        <button
          type="button"
          disabled={hiding}
          onClick={() => void hideAll()}
          aria-label={t("These aren't related")}
          title={t("These aren't related")}
          className="grid size-8 shrink-0 place-items-center rounded-md text-ink-2 hover:bg-subtle hover:text-ink disabled:opacity-50"
        >
          {hiding ? <Loader2 aria-hidden className="size-4 motion-safe:animate-spin" /> : <EyeOff aria-hidden className="size-4" />}
        </button>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {kinds.map((kind) => (
          <span key={kind} className="rounded-full border border-line-input px-2 py-0.5 text-xs text-ink-2">
            {linkKindLabel(t, kind)}
          </span>
        ))}
        <span className="ml-auto">
          <Strength value={connection.strength} />
        </span>
      </div>

      {named.length > 0 && (
        <ul className="mt-2 space-y-1 text-sm">
          {named.map((entry) => (
            <li key={entry.id} className="break-words text-ink">
              {entry.text}
            </li>
          ))}
        </ul>
      )}

      {quotes.length > 0 && (
        <div className="mt-2">
          <button
            type="button"
            aria-expanded={showQuotes}
            onClick={() => setShowQuotes((open) => !open)}
            className="flex min-h-8 items-center gap-1 text-xs font-medium text-ink-2 hover:text-ink"
          >
            <ChevronDown aria-hidden className={`size-3.5 transition-transform ${showQuotes ? "rotate-180" : ""}`} />
            {showQuotes ? t("Hide where") : t("Show where ({count})", { count: String(quotes.length) })}
          </button>
          {showQuotes && (
            <ul className="mt-1 space-y-2">
              {quotes.map((quote, i) => (
                <li key={i} className="rounded-md bg-subtle px-3 py-2 text-sm">
                  <q className="block whitespace-pre-wrap break-words">{quote.quote}</q>
                  <QuoteSource evidence={quote} here={documentName} other={connection.document} />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {hide.isError && !hiding && (
        <p role="alert" className="mt-2 text-sm text-error">
          {t("Could not hide this link. Try again.")}
        </p>
      )}
    </li>
  );
}

/** The documents linked to one document, strongest first, each with why and the quotes behind it. */
export function ConnectionList({
  caseId,
  documentId,
  documentName,
  colorOf,
  onOpenDocument,
}: {
  caseId: string;
  documentId: string;
  documentName: string;
  /** The dot colour of a linked document, so a row matches its dot in the graph. */
  colorOf?: (documentId: string) => string | undefined;
  onOpenDocument?: (documentId: string) => void;
}) {
  const t = useT();
  const { data, error, isPending } = useConnectionsQuery(caseId, documentId);
  if (isGraphDisabled(error)) return null;
  if (isPending) {
    return (
      <div className="space-y-2" aria-busy aria-label={t("Loading connections…")}>
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-20 animate-pulse rounded-lg bg-subtle" />
        ))}
      </div>
    );
  }
  if (error || !data) return <p role="alert" className="text-sm text-error">{t("Could not load connections.")}</p>;
  if (!data.connections.length) return <p className="text-sm text-ink-2">{t("No connected documents found yet.")}</p>;
  return (
    <ul className="space-y-2">
      {data.connections.map((connection) => (
        <ConnectionItem
          key={connection.document.id}
          caseId={caseId}
          documentName={documentName}
          connection={connection}
          dotColor={colorOf?.(connection.document.id)}
          onOpenDocument={onOpenDocument}
        />
      ))}
    </ul>
  );
}
