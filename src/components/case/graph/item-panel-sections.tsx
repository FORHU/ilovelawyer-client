"use client";

import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, FileQuestion, Loader2, Upload, XCircle } from "lucide-react";
import { useT } from "@/components/site/language-provider";
import { useSession } from "@/lib/auth/session";
import type { EntityType } from "@/lib/documents/graph";
import type { CaseMapItem } from "@/lib/cases/case-map";
import { NEED_COLOR, SEEN_COLOR } from "@/lib/cases/case-map";
import { cardContent, type CardActionKind } from "@/lib/cases/card-content";
import { useDismissSuggestionMutation, useEvidenceStatusQuery, type EvidenceSource } from "@/lib/cases/evidence";
import { itemDetails, plainFacts, sourceIdOf, type ItemDetails, type ItemFact } from "@/lib/cases/item-details";
import { getTimeline, timelineEventsKey } from "@/lib/cases/timeline-events";
import { formatDay } from "@/lib/format";
import type { CaseDocument } from "@/lib/types";
import type { T } from "@/lib/i18n/translate";
import { entityTypeLabel } from "./labels";
import { statusLabel } from "./group-by";

// The design's item panel sections: In plain words, Key facts and, for a date or a missing item, its header,
// actions and linked documents. Read from what the client already has; nothing here calls the AI (the
// evidence suggestions are read with the plain GET, which never writes them).

export function PanelSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-2">{title}</h3>
      {children}
    </section>
  );
}

/** A document the map hasn't listed (no map, or a new upload): read as a plain document. */
const DOCUMENT_ITEM: CaseMapItem = { id: "doc:", kind: "doc", title: "", date: null, addedAt: null, status: "none", source: "upload", people: [], parts: 0, quote: null, documentId: null };

/** What the panel says about one item: a document from its note and names, a missing item from its
 * suggestion, a date from its timeline event. */
export function usePanelDetails(
  caseId: string,
  item: CaseMapItem | null | undefined,
  document: CaseDocument | undefined,
  entities: { type: EntityType; name: string }[] | undefined,
): ItemDetails {
  const userId = useSession((s) => s.user?.id);
  // When the panel opened: a note that never came stops showing as "still reading" after a while,
  // as on the evidence screen.
  const [openedAt] = useState(() => Date.now());
  const evidence = useEvidenceStatusQuery(caseId, item?.kind === "missing");
  const timeline = useQuery({
    queryKey: timelineEventsKey(userId, caseId),
    queryFn: () => getTimeline(caseId),
    enabled: !!userId && item?.kind === "date",
    staleTime: 30_000,
  });
  const sourceId = item ? sourceIdOf(item.id) : "";
  return itemDetails(item ?? DOCUMENT_ITEM, {
    document,
    entities,
    suggestion: item?.kind === "missing" ? evidence.data?.suggestions.find((s) => s.id === sourceId) : undefined,
    event: item?.kind === "date" ? timeline.data?.find((e) => e.id === sourceId) : undefined,
    at: openedAt,
  });
}

export function PlainWords({ details }: { details: ItemDetails }) {
  const t = useT();
  // No note yet: a sentence from the dates, amounts and names found in it.
  const facts = !details.summary && !details.reading ? plainFacts(details.facts) : null;
  if (!details.summary && !details.reading && !facts) return null;
  const join = (list: string[]) => list.join(", ");
  return (
    <PanelSection title={t("In plain words")}>
      {details.summary ? (
        <p className="whitespace-pre-line leading-relaxed">{details.summary}</p>
      ) : facts ? (
        <>
          <p className="leading-relaxed">
            {[
              facts.date && t("It's dated {date}.", { date: facts.date }),
              facts.amounts.length > 0 && t("It mentions {amounts}.", { amounts: join(facts.amounts) }),
              facts.names.length > 0 && t("It names {names}.", { names: join(facts.names) }),
            ]
              .filter(Boolean)
              .join(" ")}
          </p>
          <p className="mt-1.5 text-xs text-ink-2">{t("Built from the dates and names found in it.")}</p>
        </>
      ) : (
        <p className="flex items-center gap-2 text-ink-2">
          <Loader2 aria-hidden className="size-4 motion-safe:animate-spin" />
          {t("We're still reading this one")}
        </p>
      )}
    </PanelSection>
  );
}

function sourceLabel(t: T, source: EvidenceSource): string {
  switch (source) {
    case "photos":
      return t("A photo");
    case "files":
      return t("A file you have");
    case "email":
      return t("Your email");
    case "memo":
      return t("A voice memo");
  }
}

const factLabel = (t: T, fact: ItemFact) => (fact.label === "WHERE" ? t("Where to find it") : entityTypeLabel(t, fact.label));
const factValue = (t: T, fact: ItemFact) => (fact.label === "WHERE" ? sourceLabel(t, fact.value) : fact.value);

export function KeyFacts({ facts }: { facts: ItemFact[] }) {
  const t = useT();
  if (!facts.length) return null;
  return (
    <PanelSection title={t("Key facts")}>
      <dl className="divide-y divide-line rounded-lg border border-line">
        {facts.map((fact) => (
          <div key={`${fact.label}/${fact.value}`} className="grid grid-cols-[8rem_1fr] gap-3 px-3 py-2">
            <dt className="text-xs text-ink-2">{factLabel(t, fact)}</dt>
            <dd className="min-w-0 break-words">{factValue(t, fact)}</dd>
          </div>
        ))}
      </dl>
    </PanelSection>
  );
}

function StatusDot({ item }: { item: CaseMapItem }) {
  const t = useT();
  if (item.status === "none") return null;
  const dot =
    item.status === "missing" ? (
      <span aria-hidden className="size-2.5 rounded-full border border-dashed border-ink-2" />
    ) : (
      <span aria-hidden className="size-2 rounded-full" style={{ background: item.status === "need" ? NEED_COLOR : item.status === "seen" ? SEEN_COLOR : "var(--color-ink)" }} />
    );
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-ink-2">
      {dot}
      {statusLabel(t, item.status)}
    </span>
  );
}

/** A date's or a missing item's header: its kind and date, the title in the display face, its status. */
export function MapItemHeader({ item }: { item: CaseMapItem }) {
  const t = useT();
  const missing = item.kind === "missing";
  return (
    <div className="min-w-0">
      <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ink-2">
        {missing ? <FileQuestion aria-hidden className="size-4" /> : <CalendarDays aria-hidden className="size-4" />}
        {missing ? t("Missing") : t("Date")}
        {!missing && item.date && <span className="font-normal normal-case tracking-normal">· {formatDay(item.date)}</span>}
      </p>
      <h2 className="mt-1 break-words font-display text-2xl leading-tight tracking-[-0.02em]">{item.title}</h2>
      <div className="mt-1.5">
        <StatusDot item={item} />
      </div>
    </div>
  );
}

const BUTTON = "flex min-h-10 items-center justify-center gap-2 rounded-lg px-3 font-medium disabled:opacity-70";

/** A date's or a missing item's body: what it is, where to find it, its actions and the documents linked to it. */
export function MapItemBody({
  caseId,
  item,
  details,
  now,
  onItemAction,
  linked,
}: {
  caseId: string;
  item: CaseMapItem;
  details: ItemDetails | null;
  now: number;
  onItemAction?: (kind: Exclude<CardActionKind, "open">) => void;
  /** The documents a date is linked to, as the panel lists them. */
  linked: ReactNode;
}) {
  const t = useT();
  const dismiss = useDismissSuggestionMutation(caseId);
  const card = cardContent(item, new Date(now));
  const action = card.action && card.action.kind !== "open" ? card.action.kind : null;
  const countdown = card.daysLeft == null ? null : card.daysLeft === 0 ? t("Today") : card.daysLeft === 1 ? t("1 day left") : t("{count} days left", { count: String(card.daysLeft) });
  return (
    <div className="space-y-5 text-sm">
      {item.kind === "missing" ? (
        <div className="grid place-items-center gap-3 rounded-xl border-2 border-dashed border-line-input bg-subtle p-5 text-center">
          <FileQuestion aria-hidden className="size-8 text-ink-2" />
          <div className={`grid w-full gap-2 ${action === "upload" && onItemAction ? "grid-cols-2" : "grid-cols-1"}`}>
            {action === "upload" && onItemAction && (
              <button type="button" onClick={() => onItemAction("upload")} className={`${BUTTON} bg-gold text-surface hover:opacity-90`}>
                <Upload aria-hidden className="size-4" />
                {t("Upload it")}
              </button>
            )}
            <button
              type="button"
              disabled={dismiss.isPending}
              onClick={() => dismiss.mutate({ suggestionId: sourceIdOf(item.id), dismissed: true })}
              className={`${BUTTON} border border-line-input bg-surface hover:bg-subtle`}
            >
              {dismiss.isPending ? <Loader2 aria-hidden className="size-4 motion-safe:animate-spin" /> : <XCircle aria-hidden className="size-4" />}
              {t("I don't have this")}
            </button>
          </div>
          {dismiss.isError && (
            <p role="alert" className="text-sm text-error">
              {t("Could not save that. Try again.")}
            </p>
          )}
        </div>
      ) : (
        (countdown || action) && (
          <div className="flex flex-wrap items-center gap-2">
            {countdown && (
              <span className="rounded-full px-2.5 py-1 text-xs font-semibold" style={card.tone === "due" ? { background: NEED_COLOR, color: "#fff" } : { background: "var(--color-subtle)" }}>
                {countdown}
              </span>
            )}
            {action === "confirmDate" && onItemAction && (
              <button type="button" onClick={() => onItemAction("confirmDate")} className={`${BUTTON} ml-auto bg-gold text-surface hover:opacity-90`}>
                {t("Confirm the date")}
              </button>
            )}
          </div>
        )
      )}
      {details && <PlainWords details={details} />}
      {details && <KeyFacts facts={details.facts} />}
      {linked}
    </div>
  );
}
