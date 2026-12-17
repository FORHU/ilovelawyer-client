"use client";

import { useEffect, type ReactNode } from "react";
import { Check, Eye, File, Loader2, FileAudio, FileImage, FileSpreadsheet, FileText, FileVideo, Mail, MessageCircle, Plus, Tag, Waypoints, X } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Responsive } from "@/components/device/responsive";
import { useT } from "@/components/site/language-provider";
import { formatDay } from "@/lib/format";
import type { DocumentGraph } from "@/lib/documents/graph";
import { PACK_COLOR, type CaseMapItem } from "@/lib/cases/case-map";
import type { CardActionKind } from "@/lib/cases/card-content";
import type { CaseDocument } from "@/lib/types";
import { ENTITY_KEY_PREFIX, entitiesOf, isEntityKey } from "@/lib/documents/graph-view";
import { ConnectionList } from "./connection-list";
import { useThumb } from "./graph-thumbs";
import { documentTypeLabel, entityTypeLabel, groupLabel } from "./labels";
import { KeyFacts, MapItemBody, MapItemHeader, PanelSection, PlainWords, usePanelDetails } from "./item-panel-sections";
import { useGroupPalette } from "./palette";
import { colorAt } from "@/lib/documents/graph-colors";

// The panel a dot or card opens: docked to the right of the canvas, so the graph stays in view. A document
// shows what it is, its note in plain words, its key facts and what it's connected to; a date or a missing
// item shows the same sections from its own source, with its actions; a name dot shows the documents that
// mention it.

export interface ItemPanelProps {
  caseId: string;
  graph: DocumentGraph;
  /** The picked node's key: a document's id, a name dot's key, or a date's or missing item's map id. */
  documentId: string;
  /** The case map's item for it, when the map lists it. */
  item?: CaseMapItem | null;
  /** The case's own record of a document (its note), when it is one. */
  document?: CaseDocument;
  /** When the page opened: the panel counts days from it, like the cards. */
  now: number;
  /** A missing item's Upload it, or a date's Confirm the date. */
  onItemAction?: (kind: Exclude<CardActionKind, "open">) => void;
  onClose: () => void;
  onOpenDocument: (documentId: string) => void;
  onShowLocal: (documentId: string) => void;
  /** Picking a connected document moves the card to it. */
  onSelect: (documentId: string) => void;
  /** The document whose viewer is being opened, if any. */
  openingId?: string | null;
  /** Why this document couldn't be opened. */
  openError?: string;
  /** "Ask about this": puts the item in the chat box. Without it there is no chat here. */
  onAsk?: () => void;
  /** Whether it's in the client's reply pack. */
  inPack?: boolean;
  /** "Add to reply pack" / "Remove from reply pack"; without it (not a document on the case map) there's no button. */
  onTogglePack?: () => void;
}

export function FileIcon({ mimeType, name }: { mimeType: string | null; name: string }) {
  const mime = mimeType ?? "";
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  const Icon =
    mime.startsWith("image/") || ["jpg", "jpeg", "png", "gif", "webp", "heic"].includes(ext)
      ? FileImage
      : mime.startsWith("audio/") || ["mp3", "m4a", "wav"].includes(ext)
        ? FileAudio
        : mime.startsWith("video/") || ext === "mp4"
          ? FileVideo
          : mime === "message/rfc822" || ["eml", "msg"].includes(ext)
            ? Mail
            : mime.includes("spreadsheetml") || ["xls", "xlsx", "csv"].includes(ext)
              ? FileSpreadsheet
              : mime === "application/pdf" || mime.startsWith("text/") || mime.includes("word") || ["pdf", "txt", "doc", "docx"].includes(ext)
                ? FileText
                : File;
  return <Icon aria-hidden className="size-5" />;
}

function SectionTitle({ children, count }: { children: ReactNode; count?: number }) {
  return (
    <h3 className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-ink-2">
      {children}
      {count != null && <span className="rounded-full bg-subtle px-1.5 py-px text-[11px] font-medium normal-case tracking-normal">{count}</span>}
    </h3>
  );
}

function groupIndexOf(graph: DocumentGraph, documentId: string): number {
  const community = graph.nodes.find((n) => n.key === documentId)?.attributes.community;
  return community ? graph.attributes.communities.findIndex((c) => c.id === community) : -1;
}

function NodeHeader({ graph, documentId }: { graph: DocumentGraph; documentId: string }) {
  const t = useT();
  const palette = useGroupPalette();
  const node = graph.nodes.find((n) => n.key === documentId);
  if (!node) return null;
  const a = node.attributes;
  const groupIndex = groupIndexOf(graph, documentId);
  const group = groupIndex >= 0 ? graph.attributes.communities[groupIndex] : null;
  const facts = [
    documentTypeLabel(t, a.mimeType, a.name),
    a.pageCount != null ? (a.pageCount === 1 ? t("1 page") : t("{count} pages", { count: String(a.pageCount) })) : null,
    a.uploadedAt ? t("Uploaded {date}", { date: formatDay(a.uploadedAt) }) : null,
  ].filter(Boolean);
  return (
    <div className="flex min-w-0 items-start gap-3">
      <span
        aria-hidden
        className="grid size-10 shrink-0 place-items-center rounded-lg text-surface"
        style={{ background: group ? colorAt(palette, groupIndex) : "var(--color-muted)" }}
      >
        <FileIcon mimeType={a.mimeType} name={a.name} />
      </span>
      <div className="min-w-0">
        <h2 className="line-clamp-2 break-all font-semibold leading-snug" title={a.name}>
          {a.name}
        </h2>
        <p className="mt-0.5 text-xs text-ink-2">{facts.join(" · ")}</p>
        {group && (
          <p className="mt-2 inline-flex max-w-full items-center gap-1.5 rounded-full border border-line px-2 py-0.5 text-xs">
            <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: colorAt(palette, groupIndex) }} />
            <span className="truncate">{t("Group: {name}", { name: groupLabel(t, group.label, groupIndex) })}</span>
          </p>
        )}
      </div>
    </div>
  );
}

function NodeDetails({ caseId, graph, documentId, item, document, onOpenDocument, onShowLocal, onSelect, openingId, openError }: ItemPanelProps) {
  const t = useT();
  const palette = useGroupPalette();
  const node = graph.nodes.find((n) => n.key === documentId);
  const details = usePanelDetails(caseId, item, document, node?.attributes.entities);
  if (!node) return null;
  const a = node.attributes;
  const inGraph = new Set(graph.nodes.map((n) => n.key));
  const colorOf = (id: string) => {
    const index = groupIndexOf(graph, id);
    return index >= 0 ? colorAt(palette, index) : undefined;
  };

  return (
    <div className="space-y-5 text-sm">
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => onOpenDocument(documentId)}
          disabled={!!openingId}
          aria-busy={openingId === documentId}
          className="flex min-h-10 items-center justify-center gap-2 rounded-lg bg-gold px-3 font-medium text-surface hover:opacity-90 disabled:opacity-70"
        >
          {openingId === documentId ? <Loader2 aria-hidden className="size-4 motion-safe:animate-spin" /> : <Eye aria-hidden className="size-4" />}
          {t("Open document")}
        </button>
        <button
          type="button"
          onClick={() => onShowLocal(documentId)}
          className="flex min-h-10 items-center justify-center gap-2 rounded-lg border border-line-input px-3 font-medium hover:bg-subtle"
        >
          <Waypoints aria-hidden className="size-4" />
          {t("Show local graph")}
        </button>
      </div>
      {openError && (
        <p role="alert" className="-mt-3 text-sm text-error">
          {openError}
        </p>
      )}

      <DocumentPreview caseId={caseId} documentId={documentId} name={a.name} />
      <PlainWords details={details} />
      <KeyFacts facts={details.facts} />

      <PanelSection title={t("Connected to")}>
        <ConnectionList
          caseId={caseId}
          documentId={documentId}
          documentName={a.name}
          colorOf={colorOf}
          onOpenDocument={(id) => (inGraph.has(id) ? onSelect(id) : onOpenDocument(id))}
        />
      </PanelSection>
    </div>
  );
}

/** A photo, or a document's first page, when the graph has drawn one; nothing while it hasn't. */
function DocumentPreview({ caseId, documentId, name }: { caseId: string; documentId: string; name: string }) {
  const thumb = useThumb(caseId, documentId, name);
  if (!thumb || thumb.kind === "none") return null;
  return thumb.kind === "picture" ? (
    // eslint-disable-next-line @next/next/no-img-element -- a blob or data URL the graph already made
    <img src={thumb.src} alt="" className="max-h-56 w-full rounded-lg border border-line bg-subtle object-contain" />
  ) : (
    <p className="line-clamp-6 whitespace-pre-line rounded-lg border border-line bg-subtle p-3 font-mono text-xs text-ink-2">{thumb.text}</p>
  );
}

/** The documents a date is linked to on the timeline: picking one moves the panel to it. */
function LinkedDocuments({ graph, ids, onSelect }: { graph: DocumentGraph; ids: string[]; onSelect: (id: string) => void }) {
  const t = useT();
  const palette = useGroupPalette();
  const nodes = new Map(graph.nodes.map((n) => [n.key, n.attributes]));
  const shown = ids.filter((id) => nodes.has(id));
  if (!shown.length) return null;
  return (
    <PanelSection title={t("Connected to")}>
      <ul className="space-y-2">
        {shown.map((id) => {
          const index = groupIndexOf(graph, id);
          return (
            <li key={id}>
              <button
                type="button"
                onClick={() => onSelect(id)}
                className="flex min-h-11 w-full items-center gap-2 rounded-lg border border-line bg-surface px-3 text-left hover:border-line-input hover:underline"
                title={nodes.get(id)?.name}
              >
                <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: index >= 0 ? colorAt(palette, index) : "var(--color-muted)" }} />
                <span className="truncate font-medium">{nodes.get(id)?.name}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </PanelSection>
  );
}

function MapItemDetails(props: ItemPanelProps & { item: CaseMapItem }) {
  const details = usePanelDetails(props.caseId, props.item, undefined, undefined);
  return (
    <MapItemBody
      caseId={props.caseId}
      item={props.item}
      details={details}
      now={props.now}
      onItemAction={props.onItemAction}
      linked={<LinkedDocuments graph={props.graph} ids={details.linkedDocumentIds} onSelect={props.onSelect} />}
    />
  );
}

function EntityHeader({ graph, nodeKey }: { graph: DocumentGraph; nodeKey: string }) {
  const t = useT();
  const entity = entitiesOf(graph).get(nodeKey.slice(ENTITY_KEY_PREFIX.length));
  if (!entity) return null;
  return (
    <div className="flex min-w-0 items-start gap-3">
      <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-lg bg-ink-2 text-surface">
        <Tag className="size-5" />
      </span>
      <div className="min-w-0">
        <h2 className="break-words font-semibold leading-snug">{entity.name}</h2>
        <p className="mt-0.5 text-xs text-ink-2">{entityTypeLabel(t, entity.type)}</p>
      </div>
    </div>
  );
}

/** A name dot's card: the documents that mention it. */
function EntityDetails({ graph, nodeKey, onSelect }: { graph: DocumentGraph; nodeKey: string; onSelect: (key: string) => void }) {
  const t = useT();
  const palette = useGroupPalette();
  const entity = entitiesOf(graph).get(nodeKey.slice(ENTITY_KEY_PREFIX.length));
  if (!entity) return null;
  const nodes = new Map(graph.nodes.map((n) => [n.key, n.attributes]));
  return (
    <section className="text-sm">
      <SectionTitle count={entity.documentIds.length}>{t("Mentioned in")}</SectionTitle>
      <ul className="space-y-2">
        {entity.documentIds.map((id) => {
          const a = nodes.get(id);
          const index = groupIndexOf(graph, id);
          return (
            <li key={id}>
              <button
                type="button"
                onClick={() => onSelect(id)}
                className="flex min-h-11 w-full items-center gap-2 rounded-lg border border-line bg-surface px-3 text-left hover:border-line-input hover:underline"
                title={a?.name}
              >
                <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: index >= 0 ? colorAt(palette, index) : "var(--color-muted)" }} />
                <span className="truncate font-medium">{a?.name}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** A date or a missing item: on the map, but not a document. */
const mapOnly = (item: CaseMapItem | null | undefined): item is CaseMapItem => !!item && item.kind !== "doc" && item.kind !== "photo";

/** The card's title: the document's file name, the item's title, or the name a name dot stands for. */
export function cardTitle(graph: DocumentGraph, key: string, item?: CaseMapItem | null): string {
  if (mapOnly(item)) return item.title;
  if (isEntityKey(key)) return entitiesOf(graph).get(key.slice(ENTITY_KEY_PREFIX.length))?.name ?? "";
  return graph.nodes.find((n) => n.key === key)?.attributes.name ?? "";
}

function CardHeader(props: ItemPanelProps) {
  if (mapOnly(props.item)) return <MapItemHeader item={props.item} />;
  return isEntityKey(props.documentId) ? (
    <EntityHeader graph={props.graph} nodeKey={props.documentId} />
  ) : (
    <NodeHeader graph={props.graph} documentId={props.documentId} />
  );
}

function CardBody(props: ItemPanelProps) {
  if (mapOnly(props.item)) return <MapItemDetails {...props} item={props.item} />;
  return isEntityKey(props.documentId) ? (
    <EntityDetails graph={props.graph} nodeKey={props.documentId} onSelect={props.onSelect} />
  ) : (
    <NodeDetails {...props} />
  );
}

function PanelActions({ onAsk, inPack, onTogglePack }: Pick<ItemPanelProps, "onAsk" | "inPack" | "onTogglePack">) {
  const t = useT();
  if (!onAsk && !onTogglePack) return null;
  return (
    <div className="flex gap-2">
      {onTogglePack && (
        <button
          type="button"
          onClick={onTogglePack}
          aria-pressed={!!inPack}
          className={`flex h-11 flex-1 items-center justify-center gap-2 rounded-full text-sm font-semibold ${inPack ? "border border-line bg-surface hover:border-gold" : "text-white"}`}
          style={inPack ? undefined : { background: PACK_COLOR }}
        >
          {inPack ? <Check aria-hidden className="size-4" style={{ color: PACK_COLOR }} /> : <Plus aria-hidden className="size-4" />}
          {inPack ? t("Remove from reply pack") : t("Add to reply pack")}
        </button>
      )}
      {onAsk && (
        <div className="flex-1">
          <AskButton onAsk={onAsk} />
        </div>
      )}
    </div>
  );
}

function AskButton({ onAsk }: { onAsk?: () => void }) {
  const t = useT();
  if (!onAsk) return null;
  return (
    <button
      type="button"
      onClick={onAsk}
      className="flex h-11 w-full items-center justify-center gap-2 rounded-full border border-line bg-surface text-sm font-semibold hover:border-gold"
    >
      <MessageCircle aria-hidden className="size-4" />
      {t("Ask about this")}
    </button>
  );
}

/** Docked to the right edge of the canvas, full height, with its own scroll. */
function NodePanel(props: ItemPanelProps) {
  const t = useT();
  const { onClose, graph, documentId } = props;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <aside
      role="dialog"
      aria-label={cardTitle(graph, documentId, props.item)}
      className="absolute inset-x-0 bottom-0 z-20 flex h-[78%] w-full flex-col rounded-t-2xl border-t border-line bg-surface shadow-2xl motion-safe:animate-[graph-sheet-in_200ms_ease-out] min-[760px]:inset-x-auto min-[760px]:inset-y-0 min-[760px]:right-0 min-[760px]:h-auto min-[760px]:w-[460px] min-[760px]:rounded-none min-[760px]:border-l min-[760px]:border-t-0 min-[760px]:motion-safe:animate-[graph-panel-in_180ms_ease-out]"
    >
      <div className="flex items-start gap-2 border-b border-line p-4">
        <div className="min-w-0 flex-1">
          <CardHeader {...props} />
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("Close")}
          title={t("Close")}
          className="grid size-9 shrink-0 place-items-center rounded-md text-ink-2 hover:bg-subtle hover:text-ink"
        >
          <X aria-hidden className="size-4" />
        </button>
      </div>
      {/* A new dot starts its panel at the top. */}
      <div key={documentId} className="min-h-0 flex-1 overflow-y-auto p-4">
        <CardBody {...props} />
      </div>
      {(props.onAsk || props.onTogglePack) && (
        <div className="border-t border-line p-3">
          <PanelActions onAsk={props.onAsk} inPack={props.inPack} onTogglePack={props.onTogglePack} />
        </div>
      )}
    </aside>
  );
}

export function ItemPanel(props: ItemPanelProps) {
  const name = cardTitle(props.graph, props.documentId, props.item);
  return (
    <Responsive
      desktop={<NodePanel {...props} />}
      mobile={
        <Modal open onClose={props.onClose} title={name}>
          <div className="space-y-5">
            <CardHeader {...props} />
            <CardBody {...props} />
            <PanelActions onAsk={props.onAsk} inPack={props.inPack} onTogglePack={props.onTogglePack} />
          </div>
        </Modal>
      }
    />
  );
}
