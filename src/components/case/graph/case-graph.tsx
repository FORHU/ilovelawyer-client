"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { useT } from "@/components/site/language-provider";
import { useCaseGraphQuery, useLocalGraphQuery, type DocumentGraph, type GraphNodeAttributes } from "@/lib/documents/graph";
import { applyMapFilters, documentsSignature, keepFresh, mapMarks, NO_MAP_FILTERS, nodeKeyOf, withMapItems, type CaseMap, type CaseMapStatus, type MapFilters, type MapMarks } from "@/lib/cases/case-map";
import { cardContent, type CardActionKind } from "@/lib/cases/card-content";
import { useCaseMapQuery, useMarkMapStale, useMarkMapVisit, useRefreshMapOnDocuments } from "@/lib/cases/case-map-query";
import { chromeInsets, LINK_KINDS, namesByDocument, searchMatches, toCanvasGraph } from "@/lib/documents/graph-view";
import { arrangeGroups, groupDocuments, localTimeZone, MAP_GROUP_MODES, type GroupMode } from "@/lib/documents/graph-groups";
import { GRAPH_PROGRESS_POLL_MS, graphProgress, isGraphBuilding } from "@/lib/documents/graph-progress";
import { GraphToolbar, INITIAL_TOOLBAR, useGraphSettings, type GraphZoom, type ToolbarState } from "./graph-toolbar";
import { GraphBuilding, GraphBuildingBadge, GraphEmpty } from "./graph-status";
import { useOpenDocument } from "../document-row";

type DocumentOpener = Pick<ReturnType<typeof useOpenDocument>, "open" | "openingId" | "errorFor">;
import { useGraphTheme, useGroupPalette } from "./palette";
import { colorAt } from "@/lib/documents/graph-colors";
import { cardTitle, ItemPanel } from "./node-card";
import { GraphChat } from "./graph-chat";
import type { AskTarget } from "@/lib/cases/chat-items";
import { DocumentGlance, GLANCE_SIZE, type CardLook } from "./graph-glance";
import { documentTypeLabel } from "./labels";
import { formatDay } from "@/lib/format";
import { GroupByMenu, groupNameLabel, useGroupMode } from "./group-by";
import { GraphIntro } from "./graph-intro";
import { GraphErrorBoundary } from "./graph-error-boundary";
import { GraphFallback } from "./graph-fallback";
import { GraphLegend } from "./graph-legend";
import { FIT_MARGIN, PILL, pillWidth, textMeasurer } from "./group-pill";
import { ReplyPackPill, ReplyPackSheet } from "./reply-pack";
import { useStoredSetting } from "./stored-setting";
import { parseReplyPack, replyPackKey, togglePackItem } from "@/lib/cases/reply-pack";
import { GreetingHeader } from "./greeting-header";
import { BriefingBar, useBriefingPlayer } from "./briefing-bar";
import { buildBriefing, BRIEFING_MAX_STEPS, needsYouCount } from "@/lib/cases/briefing";
import { useSession } from "@/lib/auth/session";
import { MapFilterToggles } from "./map-filters";
import { ItemCard } from "./item-card";
import { canUseWebGL } from "@/lib/documents/webgl";
import type { Case, CaseDocument } from "@/lib/types";
import { clusterBoxes, clusterCards } from "@/lib/documents/card-cluster";

// sigma needs WebGL and a window: never rendered on the server.
export const GraphCanvas = dynamic(() => import("./graph-canvas"), {
  ssr: false,
  loading: () => <div className="size-full animate-pulse bg-graph-stage" />,
});

export function DepthControl({ depth, onChange }: { depth: number; onChange: (depth: number) => void }) {
  const t = useT();
  return (
    <label className="flex h-9 items-center gap-1.5 rounded-full border border-line bg-surface pl-3 pr-1 text-sm">
      <span className="text-xs text-ink-2">{t("Steps away")}</span>
      <select
        className="h-7 rounded-full border border-line-input bg-surface px-2"
        value={depth}
        onChange={(event) => onChange(Number(event.target.value))}
      >
        {[1, 2, 3].map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </select>
    </label>
  );
}

let webglChecked: boolean | null = null;
/** Asked once per page: making a WebGL context is not free. */
const webglOnce = () => (webglChecked ??= canUseWebGL());
const subscribeNever = () => () => {};
/** Whether this browser can draw the graph; true on the server, so the first render matches. */
export const useWebGLReady = () => useSyncExternalStore(subscribeNever, webglOnce, () => true);

/** A card in the cluster layout: 1 unit across, as tall as the card is, with the design's gaps
 * (24px between cards, 64px between groups) in the same units. */
const CARD_UNITS = { width: 1, height: GLANCE_SIZE.height / GLANCE_SIZE.width };
const CARD_GAPS = { card: 24 / GLANCE_SIZE.width, group: 64 / GLANCE_SIZE.width };
/** The clear room the groups are spaced for changes in steps of this many pixels. */
const ROOM_STEP = 16;
/** How far the biggest dot draws past its centre, in pixels: a group takes this much room past its circle. */
const DOT_SPAN = 10;

/** Cases whose graph has played its intro on this page: once is enough. */
const introPlayed = new Set<string>();

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
}

const NO_KEYS: ReadonlySet<string> = new Set();

/** A document (or photo) on the map, as opposed to a missing item or a date: only these open, preview and link. */
export const isDocumentNode = (attributes: GraphNodeAttributes | undefined): boolean =>
  !!attributes && (!attributes.item || attributes.item.kind === "doc" || attributes.item.kind === "photo");

/** The map's marks on the drawn graph, with this visit's new items kept new until the tab is left: the visit
 * is stored once, when the map first draws, so a later read calls them seen. Lives in CaseGraph, so a look at a
 * local graph and back keeps them. */
function useMapMarks(caseId: string, graph: DocumentGraph | null, map: CaseMap | null): MapMarks | null {
  const [sticky, setSticky] = useState<ReadonlySet<string>>(NO_KEYS);
  const read = useMemo(() => (map && graph ? mapMarks(graph) : null), [graph, map]);
  if (read && [...read.fresh].some((key) => !sticky.has(key))) setSticky(new Set([...sticky, ...read.fresh]));
  const marks = useMemo(() => (read ? keepFresh(sticky, read) : null), [read, sticky]);
  const { mutate: markVisit } = useMarkMapVisit(caseId);
  const visitMarked = useRef(false);
  const drawn = !!read;
  useEffect(() => {
    if (!drawn || visitMarked.current) return;
    visitMarked.current = true;
    markVisit();
  }, [drawn, markVisit]);
  return marks;
}

/** The canvas with its details card laid over it. */
/** Now, read again each minute while `on`, so the greeting and the briefing's days move past midnight. */
function useMinuteClock(on: boolean): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!on) return;
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, [on]);
  return now;
}

function GraphView({
  caseId,
  graph,
  centerId,
  opener,
  onShowLocal,
  overlay,
  lead,
  groupMode,
  main = false,
  map = null,
  marks = null,
  onItemAction,
  documents,
  chat,
}: {
  caseId: string;
  /** The case, for the chat bar and assistant panel; without it the map has no chat. */
  chat?: Case;
  graph: DocumentGraph;
  /** The case's own documents, for each one's note. */
  documents?: readonly CaseDocument[];
  /** The case map the graph was merged with (withMapItems): statuses, and what's new since the last visit. */
  map?: CaseMap | null;
  /** The map's marks (useMapMarks): what's new, what needs the client, each item's status. */
  marks?: MapMarks | null;
  /** A missing item's Upload it, or a date's Confirm the date, from the selection pill. */
  onItemAction?: (kind: Exclude<CardActionKind, "open">) => void;
  centerId?: string;
  /** "Group by" and its setter; without it the graph is always laid out by its links. */
  groupMode?: [GroupMode, (mode: GroupMode) => void];
  /** The case's whole graph (not a local one): plays the intro once and marks what's new. */
  main?: boolean;
  /** Laid over the canvas's top left, above the search. */
  lead?: ReactNode;
  opener: DocumentOpener;
  onShowLocal: (documentId: string) => void;
  /** Laid over the canvas, e.g. the "still building" badge. */
  overlay?: ReactNode;
}) {
  const t = useT();
  const theme = useGraphTheme();
  const palette = useGroupPalette();
  // A local graph opens with its centre picked, so its links show at once.
  const [selected, setSelected] = useState<string | null>(centerId ?? null);
  const [toolbar, setToolbar] = useState<ToolbarState>(INITIAL_TOOLBAR);
  const [settings, setSettings] = useGraphSettings();
  const [rearrange, setRearrange] = useState(0);
  const [focus, setFocus] = useState<{ id: string } | null>(null);
  const zoomActions = useRef<Omit<GraphZoom, "percent"> | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  // How far the bar, the greeting and the chat bar reach over the stage: a fit frames the case clear of them.
  const safeArea = useCallback(() => {
    const element = stage.current;
    if (!element) return { top: 0, right: 0, bottom: 0, left: 0 };
    const chrome = [...element.querySelectorAll<HTMLElement>("[data-graph-chrome]")].map((el) => ({
      rect: el.getBoundingClientRect(),
      edge: el.dataset.graphChrome === "bottom" ? ("bottom" as const) : ("top" as const),
    }));
    return chromeInsets(element.getBoundingClientRect(), chrome);
  }, []);
  // Picking a dot opens its side panel; closing the panel keeps the selection.
  const [panelOpen, setPanelOpen] = useState(false);
  const close = useCallback(() => setPanelOpen(false), []);
  // The assistant panel and the item panel share the right edge: one at a time.
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [askTarget, setAskTarget] = useState<AskTarget | null>(null);
  // Clicking a dot or card on the canvas picks it and opens its panel; the camera stays where it is.
  const select = useCallback((key: string | null) => {
    setSelected(key);
    setPanelOpen(!!key);
    if (key) setAssistantOpen(false);
  }, []);
  const openAssistant = useCallback((open: boolean) => {
    setAssistantOpen(open);
    if (open) setPanelOpen(false);
  }, []);
  // Picking one from elsewhere (the search, a group, the panel's lists) also pans to it, at the same zoom.
  const pick = useCallback(
    (key: string | null) => {
      select(key);
      if (key) setFocus({ id: key });
    },
    [select],
  );
  // A chip (the chat's, the panel's Connected to): picks the item and flies to it at the card zoom.
  const flyPick = useCallback(
    (key: string) => {
      select(key);
      zoomActions.current?.flyTo?.(key);
    },
    [select],
  );
  const userName = useSession((s) => s.user?.name ?? null);
  // The reply pack (the design's "Add to reply pack"): the case's whole map only, kept in this browser.
  const withPack = main && !!map;
  const [pack, setPack] = useStoredSetting(replyPackKey(caseId), parseReplyPack);
  const packIds = useMemo(() => (withPack ? new Set(pack.ids) : NO_KEYS), [withPack, pack]);
  const [packOpen, setPackOpen] = useState(false);
  const [chatPrefill, setChatPrefill] = useState<{ text: string } | null>(null);

  const canvas = useMemo(
    () =>
      toCanvasGraph(graph, {
        kinds: new Set(LINK_KINDS.filter((k) => !toolbar.hiddenKinds.has(k))),
        hideOrphans: toolbar.hideOrphans,
        entityTypes: toolbar.entityTypes,
      }),
    [graph, toolbar.hiddenKinds, toolbar.hideOrphans, toolbar.entityTypes],
  );
  // Status and source read the case map: without it (it failed to load) the graph groups by date.
  const chosenMode = groupMode?.[0] ?? "links";
  const mode = !map && MAP_GROUP_MODES.includes(chosenMode) ? "date" : chosenMode;
  // New since the last visit, kept new for the rest of this one (the visit is stored once the map is drawn).
  const fresh = marks?.fresh ?? NO_KEYS;
  const [mapFilters, setMapFilters] = useState<MapFilters>(NO_MAP_FILTERS);
  const filteredOut = useMemo(() => (map ? applyMapFilters(map.items, mapFilters, new Date(), localTimeZone()) : NO_KEYS), [map, mapFilters]);
  const itemOf = useMemo(() => new Map((map?.items ?? []).map((item) => [nodeKeyOf(item), item])), [map]);
  // The cards count days from when the page opened.
  const [openedAt] = useState(() => Date.now());
  const statuses = useMemo(() => new Set<CaseMapStatus>(marks?.statusOf.values() ?? []), [marks]);
  const [zoomPercent, setZoomPercent] = useState(100);
  const [intro, setIntro] = useState(() => main && !introPlayed.has(caseId) && !prefersReducedMotion());
  // Checked after hydration (the server assumes WebGL), and again if the browser takes it away later.
  const webglReady = useWebGLReady();
  const [drawFailed, setDrawFailed] = useState(false);
  const showFallback = !webglReady || drawFailed;
  const markDrawFailed = useCallback(() => setDrawFailed(true), []);
  // The graph stays out of sight while the orb holds, so the orb never sits over the dots and names.
  const [introHolding, setIntroHolding] = useState(intro);
  const releaseIntro = useCallback(() => setIntroHolding(false), []);
  const endIntro = useCallback(() => {
    introPlayed.add(caseId);
    setIntroHolding(false);
    setIntro(false);
  }, [caseId]);

  // Grouped: the documents on the canvas sorted into groups, a block of cells each, and coloured by group.
  const groups = useMemo(() => {
    if (mode === "links") return null;
    const shown = new Set(canvas.nodes.filter((n) => n.kind === "document").map((n) => n.key));
    return groupDocuments(graph, mode)
      .map((g) => ({ ...g, documentIds: g.documentIds.filter((id) => shown.has(id)) }))
      .filter((g) => g.documentIds.length > 0);
  }, [canvas, graph, mode]);
  const groupLabels = useMemo(
    () => groups?.map((g) => ({ key: g.key, label: groupNameLabel(t, g.name), count: g.documentIds.length, color: g.color })) ?? [],
    [groups, t],
  );
  const labelWidths = useMemo(() => {
    const measure = textMeasurer();
    return new Map(groupLabels.map((g) => [g.key, pillWidth(measure, g)]));
  }, [groupLabels]);
  // The part of the stage the bar, the greeting and the chat bar leave clear: the groups are spaced so
  // every name fits there.
  const [room, setRoom] = useState<{ width: number; height: number } | null>(null);
  // While an item's panel or the assistant is open the room is held: the panel narrows the stage and
  // hides the greeting, and a new room would move every group and zoom the map back out to the whole case.
  const roomHeld = useRef(false);
  const measureRoom = useRef<(() => void) | null>(null);
  useLayoutEffect(() => {
    const element = stage.current;
    if (!element) return;
    const measure = () => {
      if (roomHeld.current) return;
      const rect = element.getBoundingClientRect();
      const inset = safeArea();
      // In steps, so a small change in the window doesn't move every dot.
      const step = (n: number) => Math.max(ROOM_STEP, Math.floor(n / ROOM_STEP) * ROOM_STEP);
      const width = step(rect.width - inset.left - inset.right - FIT_MARGIN * 2);
      const height = step(rect.height - inset.top - inset.bottom - FIT_MARGIN * 2);
      setRoom((was) => (was && was.width === width && was.height === height ? was : { width, height }));
    };
    measure();
    measureRoom.current = measure;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    // The bar and the greeting settle as they load; the briefing and the chat bar come and go at the
    // bottom, and a briefing under way mustn't see the dots move.
    for (const chrome of element.querySelectorAll('[data-graph-chrome="top"]')) observer.observe(chrome);
    return () => observer.disconnect();
  }, [safeArea, groups]);
  const grouping = useMemo(() => {
    if (!groups) return null;
    const colorOf = new Map(groups.flatMap((g) => g.documentIds.map((id) => [id, g.color] as const)));
    const arrangement = arrangeGroups(
      groups,
      room ? { ...room, labelWidths, labelHeight: PILL.height, gap: PILL.gap, dotReach: DOT_SPAN } : null,
    );
    const centreOf = new Map(arrangement.boxes.map((b) => [b.key, { x: b.x, y: b.y }]));
    const clusters = groups.map((g) => ({ key: g.key, ids: g.documentIds, centre: centreOf.get(g.key) ?? { x: 0, y: 0 } }));
    const positions = clusterCards(clusters, CARD_UNITS, CARD_GAPS);
    return {
      groups,
      colorOf,
      arrangement,
      cardLayout: { positions, boxes: clusterBoxes(clusters, positions, CARD_UNITS) },
      canvas: { ...canvas, nodes: canvas.nodes.map((n) => (n.kind === "document" ? { ...n, group: colorOf.get(n.key) ?? -1 } : n)) },
    };
  }, [canvas, groups, room, labelWidths]);
  const drawn = grouping?.canvas ?? canvas;
  const attributesOf = useMemo(() => new Map(graph.nodes.map((n) => [n.key, n.attributes])), [graph]);
  const colorOf = useMemo(() => new Map(drawn.nodes.map((n) => [n.key, n.group])), [drawn]);
  const renderCard = useCallback(
    (key: string, look: CardLook) => {
      const attributes = attributesOf.get(key);
      if (!attributes) return null;
      if (isDocumentNode(attributes)) return <DocumentGlance caseId={caseId} documentId={key} attributes={attributes} color={colorAt(palette, colorOf.get(key) ?? -1)} look={look} />;
      const item = itemOf.get(key);
      return item ? <ItemCard item={item} look={look} now={openedAt} /> : null;
    },
    [attributesOf, caseId, colorOf, itemOf, openedAt, palette],
  );
  const renderFocus = useCallback(
    (key: string) => {
      const attributes = attributesOf.get(key);
      if (!attributes) return null;
      if (isDocumentNode(attributes)) return <DocumentGlance caseId={caseId} documentId={key} attributes={attributes} color={colorAt(palette, colorOf.get(key) ?? -1)} />;
      const item = itemOf.get(key);
      return item ? <ItemCard item={item} now={openedAt} /> : null;
    },
    [attributesOf, caseId, colorOf, itemOf, openedAt, palette],
  );

  // A document is found by its name or by the people and organisations it names.
  const named = useMemo(() => namesByDocument(graph), [graph]);
  const matches = useMemo(() => searchMatches(canvas.nodes, toolbar.query, named), [canvas, toolbar.query, named]);
  // What the chat can name: every item on the canvas; a document goes with a question by its id.
  const askTargets = useMemo<AskTarget[]>(
    () =>
      canvas.nodes
        .filter((n) => n.label)
        .map((n) => ({ key: n.key, title: n.label, ...(isDocumentNode(attributesOf.get(n.key)) ? { documentId: n.key } : {}) })),
    [canvas, attributesOf],
  );

  // A dot that left the graph (a removed document, a filtered-out name) closes its card.
  const current = selected && canvas.nodes.some((n) => n.key === selected) ? selected : null;
  // Files only: dates and missing items are on the map but aren't documents.
  const documentCount = useMemo(() => graph.nodes.filter((n) => isDocumentNode(n.attributes)).length, [graph]);
  const { linkCount } = graph.attributes;
  const currentIsDocument = !!current && isDocumentNode(attributesOf.get(current));
  // A dot or card dragged into the chat box: the next question is about it, as with the item panel's Ask.
  const dropToChat = useCallback(
    (key: string) =>
      setAskTarget({ key, title: cardTitle(graph, key, itemOf.get(key)), ...(isDocumentNode(attributesOf.get(key)) ? { documentId: key } : {}) }),
    [graph, itemOf, attributesOf],
  );
  // Every item opens the panel: a document, a name dot, a date or a missing item.
  const showPanel = !!current && panelOpen;
  const documentOf = useMemo(() => new Map((documents ?? []).map((d) => [d.id, d])), [documents]);

  // The greeting and today's briefing: the case's whole map only, never a local graph.
  const greeting = main && !!map;
  const sidePanelOpen = showPanel || assistantOpen;
  // Hold the room while a side panel is open; once it closes, measure again (the same room as before, so
  // nothing moves).
  useLayoutEffect(() => {
    roomHeld.current = sidePanelOpen;
    if (!sidePanelOpen) measureRoom.current?.();
  }, [sidePanelOpen]);
  const onCanvas = useMemo(() => new Set(canvas.nodes.map((n) => n.key)), [canvas]);
  // One clock for the greeting and the briefing, read again each minute (a page left open past midnight).
  const now = useMinuteClock(greeting);
  // The steps from the map's own marks (new stays new for the visit), for items drawn on the canvas only:
  // Play shows only when there's something to play, and plays exactly these.
  const statusOf = marks?.statusOf;
  const briefingSteps = useMemo(() => {
    if (!map) return [];
    return buildBriefing(
      map.items.filter((item) => onCanvas.has(nodeKeyOf(item))),
      now,
      BRIEFING_MAX_STEPS,
      localTimeZone(),
      statusOf,
    );
  }, [map, onCanvas, now, statusOf]);
  const needsYou = useMemo(() => (map ? needsYouCount(map.items, now, localTimeZone(), statusOf) : 0), [map, now, statusOf]);
  // Each step picks its item without opening its panel, and flies to it at the card zoom.
  const showStep = useCallback((key: string) => {
    setSelected(key);
    setPanelOpen(false);
    zoomActions.current?.flyTo?.(key);
  }, []);
  // Ending it lets go of the last step's item, unless the client opened an item's panel along the way.
  const endBriefing = useCallback(() => {
    if (!showPanel) setSelected(null);
  }, [showPanel]);
  const briefing = useBriefingPlayer({ isOnMap: (key) => onCanvas.has(key), onShow: showStep, onEnd: endBriefing, hold: sidePanelOpen });
  const { play: startBriefing } = briefing;
  const playBriefing = useCallback(() => {
    setPanelOpen(false);
    setAssistantOpen(false);
    startBriefing(briefingSteps);
  }, [briefingSteps, startBriefing]);

  // Esc lets go of the selection (when a panel is open, the panel takes Esc first).
  useEffect(() => {
    if (!current || showPanel || assistantOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) pick(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [current, showPanel, assistantOpen, pick]);

  // The selection pill under the bar while the panel is closed: what's picked.
  const selection = (() => {
    if (!current || showPanel) return null;
    const node = canvas.nodes.find((n) => n.key === current);
    if (!node) return null;
    const attributes = attributesOf.get(current);
    const item = currentIsDocument ? undefined : itemOf.get(current);
    const action = item ? cardContent(item, new Date(openedAt)).action : null;
    const detail = item
      ? item.kind === "missing"
        ? t("Missing")
        : item.date
          ? formatDay(item.date)
          : null
      : node.kind === "document" && attributes
        ? [documentTypeLabel(t, attributes.mimeType, attributes.name), attributes.uploadedAt ? formatDay(attributes.uploadedAt) : null].filter(Boolean).join(" · ")
        : t("{count} documents", { count: String(canvas.edges.filter((e) => e.source === current || e.target === current).length) });
    const pillButton = "h-8 shrink-0 rounded-full border border-line px-3 text-xs font-semibold hover:border-gold focus-visible:outline-2";
    return (
      <div className="motion-rise flex max-w-full items-center gap-2 rounded-full border border-line bg-surface py-1.5 pl-4 pr-1.5 text-sm shadow-[0_12px_30px_-16px_rgba(0,0,0,0.45)]">
        <span className="min-w-0 truncate">
          <span className="font-semibold">{node.label}</span>
          {detail && <span className="text-ink-2"> · {detail}</span>}
        </span>
        {node.kind === "document" && currentIsDocument && (
          <button type="button" onClick={() => opener.open(current)} className={`${pillButton} bg-ink text-surface hover:bg-ink-soft`}>
            {t("Open")}
          </button>
        )}
        {action && action.kind !== "open" && onItemAction && (
          <button type="button" onClick={() => onItemAction(action.kind as Exclude<CardActionKind, "open">)} className={`${pillButton} bg-ink text-surface hover:bg-ink-soft`}>
            {action.kind === "upload" ? t("Upload it") : t("Confirm the date")}
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            pick(null);
            zoomActions.current?.fit();
          }}
          className={pillButton}
        >
          {t("Whole case")}
        </button>
      </div>
    );
  })();

  if (showFallback) {
    return (
      <div className="relative flex min-h-0 flex-1 flex-col">
        {lead && <div className="flex items-center gap-0.5 border-t border-line bg-surface p-1.5">{lead}</div>}
        <GraphFallback
          caseId={caseId}
          graph={graph}
          groups={grouping ? grouping.groups.map((g) => ({ key: g.key, label: groupNameLabel(t, g.name), documentIds: g.documentIds })) : null}
          isDocument={(id) => isDocumentNode(attributesOf.get(id))}
          onOpenDocument={(id) => isDocumentNode(attributesOf.get(id)) && opener.open(id)}
        />
        {overlay}
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div ref={stage} className="relative min-h-105 flex-1 overflow-hidden border-t border-line bg-graph-stage">
        <GraphErrorBoundary fallback={null} onError={markDrawFailed}>
          <GraphCanvas
            graph={drawn}
            theme={theme}
            selectedId={current}
            centerId={centerId}
            matches={matches}
            focus={focus}
            settings={settings}
            rearrange={rearrange}
            zoomRef={zoomActions}
            onZoomChange={setZoomPercent}
            arrangement={grouping?.arrangement ?? null}
          cardLayout={grouping?.cardLayout ?? null}
            groupLabels={groupLabels}
            renderCard={renderCard}
            renderFocus={renderFocus}
            focusSize={GLANCE_SIZE}
            freshIds={fresh}
            ringIds={marks?.ring}
            statusOf={marks?.statusOf}
            packIds={packIds}
            dimmed={filteredOut}
            introHold={introHolding}
            safeArea={safeArea}
            onSelect={select}
            onContextLost={markDrawFailed}
            onDropToChat={chat ? dropToChat : undefined}
            label={t("{documents} documents, {links} links", { documents: String(documentCount), links: String(linkCount) })}
            className="size-full"
          />
        </GraphErrorBoundary>
        <GraphToolbar
          graph={graph}
          state={toolbar}
          onChange={setToolbar}
          found={matches ? matches.size : null}
          onFindFirst={() => {
            const first = matches && canvas.nodes.find((n) => matches.has(n.key));
            if (first) pick(first.key);
          }}
          settings={settings}
          onSettingsChange={setSettings}
          onRearrange={() => setRearrange((n) => n + 1)}
          onPickGroup={pick}
          lead={lead}
          groupBy={groupMode ? <GroupByMenu mode={mode} onChange={groupMode[1]} withMap={!!map} /> : null}
          filters={map ? <MapFilterToggles filters={mapFilters} onChange={setMapFilters} /> : null}
          zoom={{
            percent: zoomPercent,
            zoomIn: () => zoomActions.current?.zoomIn(),
            zoomOut: () => zoomActions.current?.zoomOut(),
            fit: () => zoomActions.current?.fit(),
          }}
          shifted={assistantOpen ? "assistant" : showPanel}
          selection={briefing.state ? null : selection}
          colorGroups={grouping ? groupLabels : undefined}
        />
        {greeting && (
          <GreetingHeader name={userName} now={now} needsYou={needsYou} canPlay={briefingSteps.length > 0} onPlay={playBriefing} className={sidePanelOpen ? "hidden" : "absolute left-3 top-3 hidden xl:flex"} />
        )}
        {/* Bottom left: the folded greeting (small screens, or beside a side panel) over what the marks mean. */}
        <div
          data-graph-chrome="bottom"
          className={`pointer-events-none absolute bottom-3 left-3 z-10 flex max-w-[calc(100%-5rem)] flex-col items-start gap-2 ${chat ? "sm:bottom-[var(--graph-chat-reach,5.25rem)]" : ""} ${briefing.state ? "hidden" : ""}`}
        >
          {greeting && <GreetingHeader variant="pill" name={userName} now={now} needsYou={needsYou} canPlay={briefingSteps.length > 0} onPlay={playBriefing} className={sidePanelOpen ? "" : "xl:hidden"} />}
          {withPack && <ReplyPackPill count={pack.ids.filter((id) => attributesOf.has(id)).length} onOpen={() => setPackOpen(true)} />}
          <GraphLegend statuses={statuses} onMap={!!map} />
        </div>
        {withPack && (
          <ReplyPackSheet
            open={packOpen}
            onClose={() => setPackOpen(false)}
            pack={pack}
            titleOf={(key) => (attributesOf.has(key) ? cardTitle(graph, key, itemOf.get(key)) : null)}
            onChange={setPack}
            onPick={flyPick}
            onDraftWithAssistant={
              chat
                ? (text) => {
                    setChatPrefill({ text });
                    openAssistant(true);
                  }
                : undefined
            }
          />
        )}
        {briefing.state && (
          <BriefingBar
            state={briefing.state}
            barRef={briefing.bar}
            onNext={briefing.next}
            onTogglePause={briefing.togglePause}
            onClose={briefing.close}
            held={sidePanelOpen}
            className={`absolute bottom-3 left-3 sm:right-auto sm:w-[min(560px,calc(100%-1.5rem))] sm:-translate-x-1/2 ${chat ? "right-[4.5rem] sm:bottom-[5.25rem]" : "right-3"} ${assistantOpen ? "sm:left-1/2 min-[760px]:left-[calc((100%-380px)/2)]" : showPanel ? "sm:left-1/2 min-[760px]:left-[calc((100%-460px)/2)]" : "sm:left-1/2"}`}
          />
        )}
        {overlay}
        {intro && <GraphIntro count={documentCount} onLeave={releaseIntro} onDone={endIntro} />}
        {showPanel && current && (
          <ItemPanel
            caseId={caseId}
            graph={graph}
            documentId={current}
            item={itemOf.get(current)}
            document={documentOf.get(current)}
            now={openedAt}
            onItemAction={onItemAction}
            onClose={close}
            onOpenDocument={opener.open}
            openingId={opener.openingId}
            openError={opener.errorFor(current)}
            onShowLocal={(id) => {
              pick(null);
              onShowLocal(id);
            }}
            onSelect={flyPick}
            onAsk={
              chat
                ? () => {
                    setAskTarget({ key: current, title: cardTitle(graph, current, itemOf.get(current)), ...(currentIsDocument ? { documentId: current } : {}) });
                    openAssistant(true);
                  }
                : undefined
            }
            inPack={packIds.has(current)}
            onTogglePack={withPack && currentIsDocument ? () => setPack(togglePackItem(pack, current)) : undefined}
          />
        )}
        {chat && (
          <GraphChat
            c={chat}
            items={askTargets}
            target={askTarget}
            onTargetChange={setAskTarget}
            open={assistantOpen}
            onOpenChange={openAssistant}
            onPick={flyPick}
            shifted={showPanel}
            prefill={chatPrefill}
          />
        )}
      </div>
    </div>
  );
}

function LocalGraph({
  caseId,
  documentId,
  documents,
  onBack,
  opener,
  onShowLocal,
}: {
  caseId: string;
  documentId: string;
  documents: readonly CaseDocument[];
  onBack: () => void;
  opener: DocumentOpener;
  onShowLocal: (documentId: string) => void;
}) {
  const t = useT();
  const [depth, setDepth] = useState(1);
  const groupMode = useState<GroupMode>("links");
  const { data, error, isPending } = useLocalGraphQuery(caseId, documentId, depth);
  const name = data?.nodes.find((n) => n.key === documentId)?.attributes.name;
  // The way back and how far out the graph goes: the first controls in the graph's bar.
  const lead = (
    <>
      <button
        type="button"
        onClick={onBack}
        aria-label={t("Back to all documents")}
        title={name ? t("Documents linked to {name}", { name }) : t("Back to all documents")}
        className="flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-ink-2 hover:bg-subtle hover:text-ink focus-visible:outline-2"
      >
        <ArrowLeft aria-hidden className="size-4" />
        <span className="hidden lg:inline">{t("Back to all documents")}</span>
      </button>
      <label className="flex h-11 shrink-0 items-center gap-1.5 rounded-full px-2 text-sm hover:bg-subtle">
        <span className="hidden text-xs text-ink-2 sm:inline">{t("Steps away")}</span>
        <select
          aria-label={t("Steps away")}
          className="h-8 rounded-full border border-line-input bg-surface px-2"
          value={depth}
          onChange={(event) => setDepth(Number(event.target.value))}
        >
          {[1, 2, 3].map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>
    </>
  );

  if (isPending || error || !data) {
    return (
      <div className="relative flex min-h-105 flex-1 flex-col border-t border-line bg-graph-stage">
        <div className="absolute left-1/2 top-3 z-10 flex -translate-x-1/2 items-center gap-0.5 rounded-full border border-line bg-surface p-1.5 shadow-[0_8px_24px_-14px_rgba(0,0,0,0.45)]">{lead}</div>
        {isPending ? (
          <div className="flex-1 motion-safe:animate-pulse" />
        ) : (
          <p role="alert" className="m-auto">
            {t("Could not load the graph. Try again later.")}
          </p>
        )}
      </div>
    );
  }
  // Keyed by its centre: "Show local graph" from inside it starts afresh around the new document.
  return <GraphView key={documentId} caseId={caseId} graph={data} documents={documents} centerId={documentId} opener={opener} onShowLocal={onShowLocal} lead={lead} groupMode={groupMode} />;
}

/** The Graph tab: every document in the case as a dot, linked to the documents it belongs with.
 * `documents` are the case's own (the API's read status): with them the tab can say which step the
 * graph is on while it is built. */
export function CaseGraph({
  caseId,
  documents,
  onUpload,
  onConfirmDate,
  chat,
}: {
  caseId: string;
  /** The case, for the map's chat bar. */
  chat?: Case;
  documents: readonly CaseDocument[];
  /** Goes to the upload (the Documents tab), from the empty state and a missing item's Upload it. */
  onUpload?: () => void;
  /** Goes to where the client checks their dates (the Overview tab's timeline), from a date's Confirm the date. */
  onConfirmDate?: () => void;
}) {
  const t = useT();
  const { data, isPending } = useCaseGraphQuery(caseId, true, (graph) =>
    isGraphBuilding(graphProgress(documents, graph).stage) ? GRAPH_PROGRESS_POLL_MS : false,
  );
  // The case map adds missing items and dates, and each item's status; without it the graph shows as before.
  const mapQuery = useCaseMapQuery(caseId);
  const map = mapQuery.data ?? null;
  const signature = documentsSignature(documents);
  useRefreshMapOnDocuments(caseId, signature);
  const markMapStale = useMarkMapStale(caseId);
  // The case's own documents: a new upload the graph already has shows before the map lists it.
  const onCase = useMemo(() => new Set(signature ? signature.split(",") : []), [signature]);
  const shown = useMemo(() => (map ? withMapItems(data ?? null, map, onCase) : (data ?? null)), [data, map, onCase]);
  const marks = useMapMarks(caseId, shown, map);
  const [localId, setLocalId] = useState<string | null>(null);
  const groupMode = useGroupMode();
  // "Open document" shows the file over the graph, in the same viewer as the Documents tab.
  const opener = useOpenDocument(caseId, documents);
  const progress = graphProgress(documents, data);
  const building = isGraphBuilding(progress.stage);

  if (localId) {
    return (
      <>
        <LocalGraph caseId={caseId} documentId={localId} documents={documents} onBack={() => setLocalId(null)} opener={opener} onShowLocal={setLocalId} />
        {opener.modal}
      </>
    );
  }
  if (progress.stage === "empty" && !shown?.nodes.length && !mapQuery.isPending) return <GraphEmpty onUpload={onUpload} />;
  // The map is waited for (unless it fails), so the statuses and the visit come with the first draw.
  if (isPending || mapQuery.isPending) return <GraphBuilding progress={progress} />;
  // A graph that fails still leaves the map's own items and links to draw.
  if (!shown) return <p role="alert">{t("Could not load the graph. Try again later.")}</p>;
  // Nothing to draw yet: the whole tab is the loading screen.
  if (!shown.nodes.length) return building ? <GraphBuilding progress={progress} /> : <GraphEmpty onUpload={onUpload} />;

  return (
    <>
      <GraphView
        caseId={caseId}
        graph={shown}
        documents={documents}
        map={map}
        marks={marks}
        opener={opener}
        onShowLocal={setLocalId}
        groupMode={groupMode}
        main
        chat={chat}
        onItemAction={(kind) => {
          // Both leave the tab to change the case: read the map again on the way back.
          markMapStale();
          if (kind === "upload") onUpload?.();
          else onConfirmDate?.();
        }}
        overlay={building ? <GraphBuildingBadge progress={progress} /> : null}
      />
      {opener.modal}
    </>
  );
}
