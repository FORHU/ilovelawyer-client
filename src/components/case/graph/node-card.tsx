"use client";

import { useEffect, type ReactNode } from "react";
import { Eye, File, Loader2, FileAudio, FileImage, FileSpreadsheet, FileText, FileVideo, Mail, Tag, Waypoints, X } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Responsive } from "@/components/device/responsive";
import { useT } from "@/components/site/language-provider";
import { formatDay } from "@/lib/format";
import type { DocumentGraph, EntityType } from "@/lib/documents/graph";
import { ENTITY_KEY_PREFIX, entitiesOf, isEntityKey } from "@/lib/documents/graph-view";
import { ConnectionList } from "./connection-list";
import { documentTypeLabel, entityTypeLabel, groupLabel } from "./labels";
import { useGroupPalette } from "./palette";
import { colorAt } from "@/lib/documents/graph-colors";

// The panel a dot opens: docked to the right of the canvas like Obsidian's side panes, so the graph
// stays in view. A document shows what it is, its group, its connections and the names found in it;
// a name dot shows the documents that mention it.

export interface NodeCardProps {
  caseId: string;
  graph: DocumentGraph;
  documentId: string;
  onClose: () => void;
  onOpenDocument: (documentId: string) => void;
  onShowLocal: (documentId: string) => void;
  /** Picking a connected document moves the card to it. */
  onSelect: (documentId: string) => void;
  /** The document whose viewer is being opened, if any. */
  openingId?: string | null;
  /** Why this document couldn't be opened. */
  openError?: string;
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

function NodeDetails({ caseId, graph, documentId, onOpenDocument, onShowLocal, onSelect, openingId, openError }: NodeCardProps) {
  const t = useT();
  const palette = useGroupPalette();
  const node = graph.nodes.find((n) => n.key === documentId);
  if (!node) return null;
  const a = node.attributes;
  const byType = new Map<EntityType, string[]>();
  for (const entity of a.entities) byType.set(entity.type, [...(byType.get(entity.type) ?? []), entity.name]);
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

      <section>
        <SectionTitle>{t("Connections")}</SectionTitle>
        <ConnectionList
          caseId={caseId}
          documentId={documentId}
          documentName={a.name}
          colorOf={colorOf}
          onOpenDocument={(id) => (inGraph.has(id) ? onSelect(id) : onOpenDocument(id))}
        />
      </section>

      {byType.size > 0 && (
        <section>
          <SectionTitle>{t("Found in this document")}</SectionTitle>
          <dl className="space-y-3">
            {[...byType].map(([type, names]) => (
              <div key={type}>
                <dt className="mb-1 text-xs text-ink-2">{entityTypeLabel(t, type)}</dt>
                <dd className="flex flex-wrap gap-1.5">
                  {names.map((name) => (
                    <span key={name} className="max-w-full break-words rounded-md bg-subtle px-2 py-0.5 text-xs">
                      {name}
                    </span>
                  ))}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </div>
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

/** The card's title: the document's file name, or the name a name dot stands for. */
function cardTitle(graph: DocumentGraph, key: string): string {
  if (isEntityKey(key)) return entitiesOf(graph).get(key.slice(ENTITY_KEY_PREFIX.length))?.name ?? "";
  return graph.nodes.find((n) => n.key === key)?.attributes.name ?? "";
}

function CardHeader(props: NodeCardProps) {
  return isEntityKey(props.documentId) ? (
    <EntityHeader graph={props.graph} nodeKey={props.documentId} />
  ) : (
    <NodeHeader graph={props.graph} documentId={props.documentId} />
  );
}

function CardBody(props: NodeCardProps) {
  return isEntityKey(props.documentId) ? (
    <EntityDetails graph={props.graph} nodeKey={props.documentId} onSelect={props.onSelect} />
  ) : (
    <NodeDetails {...props} />
  );
}

/** Docked to the right edge of the canvas, full height, with its own scroll. */
function NodePanel(props: NodeCardProps) {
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
      aria-label={cardTitle(graph, documentId)}
      className="absolute inset-y-0 right-0 z-20 flex w-[min(24rem,100%)] flex-col border-l border-line bg-surface shadow-2xl motion-safe:animate-[graph-panel-in_180ms_ease-out]"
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
    </aside>
  );
}

export function NodeCard(props: NodeCardProps) {
  const name = cardTitle(props.graph, props.documentId);
  return (
    <Responsive
      desktop={<NodePanel {...props} />}
      mobile={
        <Modal open onClose={props.onClose} title={name}>
          <div className="space-y-5">
            <CardHeader {...props} />
            <CardBody {...props} />
          </div>
        </Modal>
      }
    />
  );
}
