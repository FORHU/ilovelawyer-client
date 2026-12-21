"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject, type ReactNode } from "react";
import { UndirectedGraph } from "graphology";
import Sigma from "sigma";
import { animateNodes } from "sigma/utils";
import forceAtlas2, { inferSettings } from "graphology-layout-forceatlas2";
import FA2Layout from "graphology-layout-forceatlas2/worker";
import { useT } from "@/components/site/language-provider";
import { placeFocusCard, placeGroupLabels, type CanvasGraph, type FocusSide, type Insets, type LabelCandidate } from "@/lib/documents/graph-view";
import { NEED_COLOR, PACK_COLOR, statusColor, type CaseMapStatus } from "@/lib/cases/case-map";
import { SPACING, type Arrangement, type GroupBox, type Point } from "@/lib/documents/graph-groups";
import { DEFAULT_GRAPH_SETTINGS, layoutForces, withAlpha, type GraphDisplaySettings } from "@/lib/documents/graph-settings";
import { GLANCE_SIZE as CARD_SIZE, type CardLook } from "./graph-glance";
import type { GraphZoom } from "./graph-toolbar";
import { useGroupPalette, type GraphTheme } from "./palette";
import { colorAt } from "@/lib/documents/graph-colors";
import { subDotOffsets } from "@/lib/documents/sub-dots";
import { cardPosition, groupFrame } from "@/lib/documents/card-cluster";
import { watchContextLoss } from "@/lib/documents/webgl";
import { DOT_REACH, FIT_MARGIN, PILL, pillWidth as measurePill, textMeasurer } from "./group-pill";
import { chatDropTracker, screenPoint } from "./chat-drop";

// The Obsidian-style canvas: sigma draws it with WebGL, ForceAtlas2 lays it out in a web worker.
// Thin grey links, names under the dots that fade as you zoom out, and any dot can be dragged
// while the others follow. The selected dot keeps its neighbourhood lit and the rest dimmed until
// it is let go; hovering another dot previews that dot's neighbourhood while the pointer is on it.
//
// Grouped ("Group by" other than Connections), the dots move into a circle per group, the circles
// side by side in rows in the groups' order, each with its name above it. Only the dots show: no names, and no links until a dot is
// hovered or clicked, when its links and linked dots light up. Zoomed in far enough, each document's
// card (with its name and details) replaces its dot: cards are HTML laid over the WebGL, sized to the
// spacing, so they never overlap. Loaded through next/dynamic with ssr off (see case-graph.tsx): sigma needs a browser.
//
// A 2D layer over the WebGL draws the dots themselves, so they can move: a slow wave from the middle,
// a little drift, a nudge out of the pointer's way, breathing for documents new since the last
// visit, and a slow pulse ring on those and on the selected one. All still for reduced motion.

export interface ViewportPoint {
  x: number;
  y: number;
}

/** Zoomed in and grouped, where each document's card goes: one cluster per group, and each cluster's
 * frame for the group's name. Graph units, with a full-size card 1 unit across. */
export interface CardLayout {
  positions: ReadonlyMap<string, Point>;
  boxes: GroupBox[];
}

/** A group's name over its block of cells. */
export interface GroupLabel {
  key: string;
  label: string;
  count: number;
  color: number;
}

interface NodeAttrs {
  x: number;
  y: number;
  size: number;
  label: string;
  color: string;
  /** The document's group colour's place; -1 for none. */
  group: number;
  kind: string;
  /** A document's pages, for its small dots; 0 when unknown. */
  pages: number;
  fixed?: boolean;
  [key: string]: unknown;
}

interface EdgeAttrs {
  weight: number;
  size: number;
  [key: string]: unknown;
}

/** Grouped, the gap kept between neighbouring dots, and the smallest a dot draws to keep it, in pixels. */
const DOT_GAP = 6;
const MIN_DOT_R = 2;
/** Room around a card in its cell, in screen pixels at full size. */
const CARD_GAP = 24;
/** Cards (previews of the files) replace the dots from this zoom on. */
const CARDS_FROM_PERCENT = 180;
/** Clustered cards grow from CARD_MIN_SCALE at CARDS_FROM_PERCENT to full size here. */
const CARDS_FULL_PERCENT = 300;
const CARD_MIN_SCALE = 0.55;
/** Below this zoom, each page past a document's first shows as a small dot beside it. */
const SUB_DOTS_BELOW_PERCENT = 180;
/** A small dot's radius in pixels, and how strongly it shows against its document's colour. */
const SUB_DOT_RADIUS = 1.4;
const SUB_DOT_ALPHA = 0.5;
/** Clustered cards smaller than this (a big case, little room) stay dots: they couldn't be read. */
const CARD_READABLE_SCALE = 0.3;
/** The hover line from a card to the cards it's linked to: the design's gold, dashed. */
const LINK_DASH = "6 6";
const LINK_GOLD = "#c48a00";
/** Without groups the dots can sit close together: their cards never shrink below this. */
const FREE_CARD_MIN_SCALE = 0.4;
/** Most cards drawn at once; past it the dots stay (a very big case zoomed out a little). */
const MAX_CARDS = 120;
const ARRANGE_MS = 650;
/** On a phone (under 640px) the cards draw at 0.84 of their size, as in the design. */
const PHONE_QUERY = "(max-width: 639px)";
const PHONE_CARD_SCALE = 0.84;
/** A flight to one item (the briefing, a chip): the design's 0.8 s. */
const FLY_MS = 800;
/** Past this many dots they stay still: the drift would cost more than it gives. */
const MAX_MOVING = 400;
/** How long one spark (a dot swelling and its ring spreading) lasts, in seconds. */
const SPARK_S = 2.2;
/** How many dots in one group may spark at the same time. */
const SPARKS_PER_GROUP = 3;
/** How far the pointer pushes dots, in pixels. */
const POINTER_REACH = 80;
/** Zoom limits: 1000% (ratio 0.1) in to 20% (ratio 5) out, 100% being the whole graph in view. */
const MIN_RATIO = 0.1;
const MAX_RATIO = 5;
/** The most of the stage's width a fit keeps clear either side for the groups' name pills. */
const FIT_SIDE_SHARE = 0.2;
/** The least room a fit frames into, so a tiny window still shows something. */
const MIN_FIT_ROOM = 120;
/** How long the camera takes to settle on the framed case once the dots reach their groups. */
const FIT_SETTLE_MS = 300;
/** Room between the clicked dot and its card, in pixels; and the bar's height, which the card stays under. */
const FOCUS_CARD_GAP = 12;
const TOP_BAR_ROOM = 76;
/** The clicked card grows out of its dot's side. */
const FOCUS_ORIGIN: Record<FocusSide, string> = { above: "50% 100%", below: "50% 0", right: "0 50%", left: "100% 50%" };
/** How often the chrome at the bottom (the chat bar, the briefing) is measured again while the camera moves. */
const BOTTOM_ROOM_MS = 250;

/** What sigma paints a dot the 2D layer draws instead: nothing, though it still answers hover and click. */
const CLEAR = "rgba(0,0,0,0)";

/** A card's float: 4.5 to 6 seconds a bob, started at its own point, from its key. */
function floatStyle(key: string) {
  const seed = seedOf(key);
  return { animationDuration: `${4.5 + (seed % 7) * 0.25}s`, animationDelay: `-${(seed % 60) / 10}s` };
}

/** A stable small number per key, so each dot drifts on its own rhythm. */
function seedOf(key: string): number {
  let h = 7;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) % 9973;
  return h;
}

/** Where a document's dot starts: where it was before a refresh, else on a circle in upload order. */
function startPosition(index: number, count: number, previous: ViewportPoint | undefined): ViewportPoint {
  if (previous) return previous;
  const angle = (2 * Math.PI * index) / Math.max(count, 1);
  const radius = 10 + Math.sqrt(count) * 4;
  // A small fixed wobble: points exactly on a circle can stall the first steps of the layout.
  return { x: radius * Math.cos(angle) + ((index * 7) % 5) * 0.1, y: radius * Math.sin(angle) + ((index * 3) % 5) * 0.1 };
}

/** A dot's colour: its group's, or "" for a name dot (the reducer gives those the theme's ink). */
function dotColor(kind: string, group: number, palette: readonly string[]): string {
  return kind === "entity" ? "" : colorAt(palette, group);
}

function buildGraph(data: CanvasGraph, previous: Map<string, ViewportPoint>, palette: readonly string[]): UndirectedGraph<NodeAttrs, EdgeAttrs> {
  const graph = new UndirectedGraph<NodeAttrs, EdgeAttrs>();
  data.nodes.forEach((node, i) => {
    graph.addNode(node.key, {
      ...startPosition(i, data.nodes.length, previous.get(node.key)),
      size: node.size,
      label: node.label,
      color: dotColor(node.kind, node.group, palette),
      group: node.group,
      kind: node.kind,
      pages: node.pages ?? 0,
    });
  });
  for (const edge of data.edges) {
    if (!graph.hasNode(edge.source) || !graph.hasNode(edge.target) || graph.hasEdge(edge.source, edge.target)) continue;
    graph.addEdge(edge.source, edge.target, { weight: edge.weight, size: 0.5 + edge.weight * 0.9 });
  }
  return graph;
}

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
}

/** How long the layout runs after a change: long enough to settle, short enough to stop drifting. */
function burstMs(order: number): number {
  return Math.min(6000, 1500 + order * 20);
}

/**
 * What the HTML over the canvas shows. Only which items show lives in React state; where they sit is
 * written straight to their elements (see Placer), so moving the camera never re-renders a card.
 */
interface Overlay {
  /** The documents shown as cards; empty when dots show. */
  cards: string[];
  /** The groups whose name pill shows, each beside its block. */
  pills: string[];
  /** The clicked document's card by its dot: over it, or under or beside it where the bars leave no room. */
  focus: { key: string; side: FocusSide } | null;
}

const NO_OVERLAY: Overlay = { cards: [], pills: [], focus: null };

/** Keeps each overlay element's CSS transform, and writes it to the element as soon as it mounts. */
class Placer {
  private readonly elements = new Map<string, HTMLElement>();
  private readonly transforms = new Map<string, string>();
  private readonly refs = new Map<string, (el: HTMLElement | null) => void>();

  /** A stable ref callback for one item, so React doesn't detach and reattach it on every render. */
  ref(id: string): (el: HTMLElement | null) => void {
    let fn = this.refs.get(id);
    if (!fn) {
      fn = (el) => {
        if (!el) {
          this.elements.delete(id);
          return;
        }
        this.elements.set(id, el);
        const transform = this.transforms.get(id);
        if (transform) el.style.transform = transform;
      };
      this.refs.set(id, fn);
    }
    return fn;
  }

  /** Moves every shown element to its new place. */
  place(transforms: Map<string, string>) {
    this.transforms.clear();
    for (const [id, transform] of transforms) this.transforms.set(id, transform);
    for (const [id, el] of this.elements) {
      const transform = transforms.get(id);
      if (transform && el.style.transform !== transform) el.style.transform = transform;
    }
  }
}

export default function GraphCanvas({
  graph: data,
  theme,
  selectedId,
  centerId,
  matches = null,
  focus = null,
  settings = DEFAULT_GRAPH_SETTINGS,
  rearrange = 0,
  zoomRef,
  onZoomChange,
  arrangement = null,
  cardLayout = null,
  groupLabels = [],
  renderCard,
  renderFocus,
  focusSize = CARD_SIZE,
  freshIds,
  ringIds,
  statusOf,
  packIds,
  dimmed,
  introHold = false,
  safeArea,
  onSelect,
  onSelectedPosition,
  onContextLost,
  onDropToChat,
  label,
  className,
}: {
  graph: CanvasGraph;
  theme: GraphTheme;
  selectedId: string | null;
  /** In a local graph, the document it is drawn around: always labelled. */
  centerId?: string;
  /** Search hits: the rest are dimmed. null when nothing is searched. */
  matches?: ReadonlySet<string> | null;
  /** A dot to move the camera to; a new object moves it again. */
  focus?: { id: string } | null;
  /** Sizes, name fading and forces (the settings panel). */
  settings?: GraphDisplaySettings;
  /** Bump to scatter the dots and lay them out again. */
  rearrange?: number;
  /** Filled with the zoom actions, for the bar's buttons. */
  zoomRef?: MutableRefObject<Omit<GraphZoom, "percent"> | null>;
  /** The zoom level as a percentage (100 = the whole graph in view), as it changes. */
  onZoomChange?: (percent: number) => void;
  /** Where each document goes when grouped; null for the free, force-directed layout. */
  arrangement?: Arrangement | null;
  /** Grouped, where the cards cluster when zoomed in; without it they sit on their dots. */
  cardLayout?: CardLayout | null;
  /** The groups' names, drawn over their blocks while grouped. */
  groupLabels?: GroupLabel[];
  /** A document's card, shown in place of its dot when grouped and zoomed in. */
  renderCard?: (key: string, look: CardLook) => ReactNode;
  /** The clicked document's pop-up (a preview of the file); its card when not given. */
  renderFocus?: (key: string) => ReactNode;
  /** The pop-up's size in pixels, to place it by its dot. */
  focusSize?: { width: number; height: number };
  /** New since the last visit: the dot breathes (and wears the pulse ring when ringIds is not given). */
  freshIds?: ReadonlySet<string>;
  /** Dots that wear the slow pulse ring: on the case map, what needs the client. Defaults to freshIds. */
  ringIds?: ReadonlySet<string>;
  /** Each item's status on the case map: need, new and seen colour the dot; a missing item is a dashed outline. */
  statusOf?: ReadonlyMap<string, CaseMapStatus>;
  /** In the client's reply pack: the dot is green, whatever its status. */
  packIds?: ReadonlySet<string>;
  /** Set far back by a filter (Needs you, Today). */
  dimmed?: ReadonlySet<string>;
  /** Hidden while the intro's orb holds; the graph grows in once this turns false. */
  introHold?: boolean;
  /** How far the controls laid over the canvas reach in from each edge, in pixels: a fit keeps the case clear of them. */
  safeArea?: () => Insets;
  onSelect: (key: string | null) => void;
  /** Where the selected dot is on screen, as the camera and layout move it; null when off. */
  onSelectedPosition?: (point: ViewportPoint | null) => void;
  /** The browser took WebGL away after the map had drawn (a GPU reset, too many tabs). */
  onContextLost?: () => void;
  /** A dot or card let go over the chat box: the next question is about that item. It goes back to its place. */
  onDropToChat?: (key: string) => void;
  /** What the canvas shows, for screen readers. */
  label: string;
  className?: string;
}) {
  const t = useT();
  const palette = useGroupPalette();
  const paletteRef = useRef(palette);
  const container = useRef<HTMLDivElement>(null);
  const cardLayer = useRef<HTMLDivElement>(null);
  const ambientCanvas = useRef<HTMLCanvasElement>(null);
  /** Where the pointer is over the canvas, for the dots to move out of its way. */
  const pointer = useRef<ViewportPoint | null>(null);
  /** Draws the ambient layer on the next frame. Set while a canvas exists. */
  const ambientRef = useRef<(() => void) | null>(null);
  const sigmaRef = useRef<Sigma<NodeAttrs, EdgeAttrs> | null>(null);
  const graphRef = useRef<UndirectedGraph<NodeAttrs, EdgeAttrs> | null>(null);
  /** Restarts the layout for a burst, with the current forces. Set while a canvas exists. */
  const runLayoutRef = useRef<((scatter?: boolean) => void) | null>(null);
  /** Re-lights the neighbourhood in focus (a new selection). Set while a canvas exists. */
  const lightRef = useRef<(() => void) | null>(null);
  /** Moves the dots to the arrangement, or back to the free layout. Set while a canvas exists. */
  const arrangeRef = useRef<((resetCamera: boolean) => void) | null>(null);
  /** A card's hover and focus light its neighbourhood as a dot's would. */
  const hoverRef = useRef<((key: string | null) => void) | null>(null);
  const positions = useRef(new Map<string, ViewportPoint>());
  // The reducers and handlers read these, so a new theme, selection or callback needs no new Sigma.
  const themeRef = useRef(theme);
  const selectedRef = useRef(selectedId);
  const centerRef = useRef(centerId);
  const matchesRef = useRef(matches);
  const settingsRef = useRef(settings);
  const arrangementRef = useRef(arrangement);
  const safeAreaRef = useRef(safeArea);
  /** Frames the whole case in the room the controls leave. Set while a canvas exists. */
  const fitRef = useRef<((duration: number) => void) | null>(null);
  const cardLayoutRef = useRef(cardLayout);
  /** Cards the pointer has dragged, where they were let go (graph units). Cleared by a new layout. */
  const draggedRef = useRef(new Map<string, Point>());
  // Whether the cards show in their own clusters right now (set by the overlay, read by the camera moves).
  const clusteredRef = useRef(false);
  /** Starts dragging a card from a press; false when the card can't be dragged. Set while a canvas exists. */
  const startDragRef = useRef<((key: string, clientX: number, clientY: number) => boolean) | null>(null);
  /** Re-places the HTML over the canvas on the next frame. Set while a canvas exists. */
  const overlayRef = useRef<(() => void) | null>(null);
  const linkPath = useRef<SVGPathElement>(null);
  /** The arrangement the dots were last moved to, so a new one moves them once. */
  const appliedRef = useRef<Arrangement | null | undefined>(undefined);
  const hasCardsRef = useRef(!!renderCard);
  const focusSizeRef = useRef(focusSize);
  const groupLabelsRef = useRef(groupLabels);
  const freshRef = useRef(freshIds);
  const ringRef = useRef(ringIds);
  const statusRef = useRef(statusOf);
  const packRef = useRef(packIds);
  const dimmedRef = useRef(dimmed);
  const onSelectRef = useRef(onSelect);
  const onPositionRef = useRef(onSelectedPosition);
  const onZoomRef = useRef(onZoomChange);
  const onContextLostRef = useRef(onContextLost);
  const onDropRef = useRef(onDropToChat);
  const lastPoint = useRef<string>("");
  useLayoutEffect(() => {
    safeAreaRef.current = safeArea;
    themeRef.current = theme;
    selectedRef.current = selectedId;
    centerRef.current = centerId;
    matchesRef.current = matches;
    settingsRef.current = settings;
    arrangementRef.current = arrangement;
    cardLayoutRef.current = cardLayout;
    hasCardsRef.current = !!renderCard;
    focusSizeRef.current = focusSize;
    groupLabelsRef.current = groupLabels;
    freshRef.current = freshIds;
    ringRef.current = ringIds;
    statusRef.current = statusOf;
    packRef.current = packIds;
    dimmedRef.current = dimmed;
    onSelectRef.current = onSelect;
    onPositionRef.current = onSelectedPosition;
    onZoomRef.current = onZoomChange;
    onContextLostRef.current = onContextLost;
    onDropRef.current = onDropToChat;
  });

  // Whether the screen is phone-sized now: the cards shrink, and are placed again when it changes (a rotation).
  const phoneRef = useRef(false);
  useEffect(() => {
    const query = window.matchMedia?.(PHONE_QUERY);
    if (!query) return;
    const update = () => {
      phoneRef.current = query.matches;
      overlayRef.current?.();
    };
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  const [overlay, setOverlay] = useState<Overlay>(NO_OVERLAY);
  // When the intro lets go, the graph grows in once; the class comes off when that has played.
  const [wasHeld, setWasHeld] = useState(introHold);
  const [growing, setGrowing] = useState(false);
  if (wasHeld !== introHold) {
    setWasHeld(introHold);
    setGrowing(!introHold);
  }
  const [placer] = useState(() => new Placer());
  const [look, setLook] = useState<{ focus: string | null; linked: ReadonlySet<string> }>({ focus: null, linked: new Set() });

  // Only what's drawn: a refetch that changes nothing visible (a new build stamp) keeps the layout.
  const shape = useMemo(() => JSON.stringify([data.nodes.map((n) => [n.key, n.label, n.group, n.size, n.pages ?? 0]), data.edges.map((e) => [e.key, e.weight])]), [data]);
  const labelOf = useMemo(() => new Map(data.nodes.map((n) => [n.key, n.label])), [data]);

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    const saved = positions.current;
    const graph = buildGraph(data, saved, paletteRef.current);
    graphRef.current = graph;
    const reduced = prefersReducedMotion();
    const baseSettings = { ...inferSettings(graph), barnesHutOptimize: graph.order > 300 };
    const fa2Settings = () => ({ ...baseSettings, ...layoutForces(settingsRef.current) });
    if (reduced && graph.order > 1 && !arrangementRef.current) forceAtlas2.assign(graph, { iterations: 300, settings: fa2Settings(), getEdgeWeight: "weight" });

    const reportPosition = (sigma: Sigma<NodeAttrs, EdgeAttrs>) => {
      const report = onPositionRef.current;
      if (!report) return;
      const id = selectedRef.current;
      if (!id || !graph.hasNode(id)) {
        if (lastPoint.current !== "none") {
          lastPoint.current = "none";
          report(null);
        }
        return;
      }
      const point = sigma.graphToViewport(graph.getNodeAttributes(id));
      const key = `${Math.round(point.x)},${Math.round(point.y)}`;
      if (key === lastPoint.current) return;
      lastPoint.current = key;
      report({ x: point.x, y: point.y });
    };

    let dragging: string | null = null;
    let hovered: string | null = null;
    // The dot whose neighbourhood is lit: the one being dragged, else hovered, else selected.
    let focusKey: string | null = null;
    // Whether cards stand in for the document dots (grouped and zoomed in).
    let carded = false;
    // Carded with the cards in their own clusters, away from the dots: sigma's links would point at the dots.
    let clustered = false;
    // Grouped, the 2D layer draws the dots so they can move; the reducer leaves their look here.
    const paint = new Map<string, { color: string; z: number }>();
    // When the camera last moved: the pointer pushes dots only while it's still.
    let cameraMovedAt = 0;

    const sigma = new Sigma<NodeAttrs, EdgeAttrs>(graph, element, {
      settings: {
        stagePadding: 40,
        minCameraRatio: MIN_RATIO,
        maxCameraRatio: MAX_RATIO,
        // Names show on the cards only, never under the dots.
        renderLabels: false,
        // Sizes are screen pixels (sigma v4 defaults to graph units, which blows a small graph's dots up to fill the view).
        itemSizesReference: "screen",
        hideEdgesOnMove: graph.size > 2000,
        allowInvalidContainer: true,
        enableNodeDrag: true,
        dragPositionToAttributes: (position) => ({ x: position.x, y: position.y }),
      },
      nodeReducer: (key, display, attrs, state) => {
        const th = themeRef.current;
        const s = settingsRef.current;
        const selected = key === selectedRef.current;
        const found = matchesRef.current;
        const focusNode = key === focusKey;
        const lit = focusNode || state.isHighlighted || selected;
        const dim = (!!focusKey && !lit) || (!!found && !found.has(key) && !selected);
        const filtered = !selected && !focusNode && !!dimmedRef.current?.has(key);
        const status = statusRef.current?.get(key);
        const base =
          attrs.kind === "entity" ? th.ink2 : packRef.current?.has(key) ? PACK_COLOR : statusColor(status, th.ink, display.color || th.muted, th.muted);
        // Obsidian-small: a document is 3–10 px across the radius at the default size.
        const size = display.size * 0.6 * s.nodeSize * (selected ? 1.3 : 1);
        // Under its card the dot only anchors the links: no colour, no name.
        if (carded && attrs.kind === "document") return { color: CLEAR, size, label: null, zIndex: 0 };
        // Dots only (names belong to the cards), drawn moving by the 2D layer; sigma keeps an
        // invisible dot of the same size, which answers hover and click and anchors the links.
        const z = focusNode ? 3 : selected ? 2 : state.isHighlighted ? 1 : 0;
        paint.set(key, { color: focusNode ? th.gold : filtered ? withAlpha(base, 0.12) : dim ? withAlpha(base, 0.18) : base, z });
        return {
          color: CLEAR,
          size: focusNode ? size * 1.15 : size,
          label: null,
          labelVisibility: "hidden",
          backdropVisibility: "hidden",
          zIndex: z,
        };
      },
      edgeReducer: (_key, display, _attrs, state) => {
        const th = themeRef.current;
        const width = display.size * settingsRef.current.linkThickness;
        // Links show only for the dot hovered, clicked or dragged; over clustered cards, the dashed lines show them.
        if (clustered) return { visibility: "hidden" };
        if (state.isHighlighted) return { color: th.gold, size: width + 0.4, zIndex: 1 };
        return { visibility: "hidden" };
      },
    });
    sigmaRef.current = sigma;

    /** Lights the neighbourhood of the dot in focus: dragged, else hovered, else selected. */
    const light = () => {
      const selected = selectedRef.current;
      const node = dragging ?? hovered ?? (selected && graph.hasNode(selected) ? selected : null);
      if (node === focusKey) return;
      focusKey = node;
      sigma.setNodesState(graph.nodes(), { isHighlighted: false });
      sigma.setEdgesState(graph.edges(), { isHighlighted: false });
      const linked = node ? graph.neighbors(node) : [];
      if (node) {
        sigma.setNodesState(linked, { isHighlighted: true });
        sigma.setEdgesState(graph.edges(node), { isHighlighted: true });
      }
      setLook({ focus: node, linked: new Set(linked) });
      sigma.refresh({ skipIndexation: true });
      overlayRef.current?.();
    };
    lightRef.current = light;
    hoverRef.current = (key) => {
      hovered = key;
      light();
    };

    // The HTML over the canvas (cards, group names) follows the camera and the dots.
    const measure = textMeasurer();
    const pillWidth = (group: { label: string; count: number }) => measurePill(measure, group);
    let overlayFrame = 0;
    let lastOverlay = "";
    // How far the chat bar and the briefing reach up the stage, read at most every BOTTOM_ROOM_MS.
    let bottomAt = -Infinity;
    let bottomPx = 0;
    const bottomRoom = () => {
      const now = performance.now();
      if (now - bottomAt > BOTTOM_ROOM_MS) {
        bottomAt = now;
        bottomPx = safeAreaRef.current?.().bottom ?? 0;
      }
      return bottomPx;
    };
    const syncOverlay = () => {
      const arrangement = arrangementRef.current;
      const { width: W, height: H } = sigma.getDimensions();
      let scale = 0;
      const cards: { key: string; x: number; y: number }[] = [];
      const pills: { key: string; x: number; y: number }[] = [];
      const zoomPercent = 100 / sigma.getCamera().getState().ratio;
      const layout = arrangement ? cardLayoutRef.current : null;
      if (W && H && hasCardsRef.current && zoomPercent >= CARDS_FROM_PERCENT - 0.5) {
        const margin = Math.max(CARD_SIZE.width, CARD_SIZE.height);
        const inView = (key: string, at: { x: number; y: number }) => {
          const p = sigma.graphToViewport(at);
          if (p.x < -margin || p.x > W + margin || p.y < -margin || p.y > H + margin) return;
          cards.push({ key, x: Math.round(p.x), y: Math.round(p.y) });
        };
        if (layout) {
          for (const [key, at] of layout.positions) if (graph.hasNode(key)) inView(key, draggedRef.current.get(key) ?? at);
        } else {
          graph.forEachNode((key, attrs) => {
            if (attrs.kind === "document") inView(key, attrs);
          });
        }
        if (cards.length > MAX_CARDS) cards.length = 0;
        else if (cards.length && layout) {
          // The design's growth, 0.55 at 180% to full at 300%, but never past what fits: a card is
          // one graph unit across in the layout, so that's how wide it may be on screen.
          const origin = sigma.graphToViewport({ x: 0, y: 0 });
          const across = sigma.graphToViewport({ x: 1, y: 0 });
          const fit = Math.hypot(across.x - origin.x, across.y - origin.y) / CARD_SIZE.width;
          const grown = Math.min(1, Math.max(0, (zoomPercent - CARDS_FROM_PERCENT) / (CARDS_FULL_PERCENT - CARDS_FROM_PERCENT)));
          scale = Math.min(CARD_MIN_SCALE + (1 - CARD_MIN_SCALE) * grown, fit);
          if (scale < CARD_READABLE_SCALE) {
            scale = 0;
            cards.length = 0;
          }
        } else if (cards.length) {
          // Grouped, neighbours are one spacing apart across and 0.87 of it between rows (a
          // hexagonal grid). Free, the typical gap is the median distance to each card's nearest
          // neighbour. A card fits when both its width and its height do.
          let cellPx: number;
          if (arrangement) {
            const origin = sigma.graphToViewport({ x: 0, y: 0 });
            const across = sigma.graphToViewport({ x: SPACING, y: 0 });
            cellPx = Math.hypot(across.x - origin.x, across.y - origin.y);
          } else {
            const nearest = cards.map((a) => cards.reduce((best, b) => (a === b ? best : Math.min(best, Math.hypot(a.x - b.x, a.y - b.y))), Infinity)).sort((a, b) => a - b);
            cellPx = nearest[Math.floor(nearest.length / 2)];
            if (!Number.isFinite(cellPx)) cellPx = Infinity;
          }
          const fit = Math.min(1, cellPx / Math.max(CARD_SIZE.width + CARD_GAP, (CARD_SIZE.height + CARD_GAP) / (Math.sqrt(3) / 2)));
          scale = Math.max(arrangement ? 0 : FREE_CARD_MIN_SCALE, fit);
          if (scale <= 0) cards.length = 0;
        }
      }
      if (arrangement && W && H) {
        // Name pills, biggest group first, each over its block (or, where that's taken, under or beside it),
        // clear of every dot and every other pill.
        const labels = new Map(groupLabelsRef.current.map((g) => [g.key, g]));
        const frames = scale > 0 && layout ? layout.boxes : arrangement.boxes;
        const candidates: LabelCandidate[] = [];
        for (const box of frames) {
          const group = labels.get(box.key);
          if (!group) continue;
          const a = sigma.graphToViewport({ x: box.x - box.width / 2, y: box.y + box.height / 2 });
          const b = sigma.graphToViewport({ x: box.x + box.width / 2, y: box.y - box.height / 2 });
          candidates.push({
            key: box.key,
            // A dot draws a few pixels past its centre, however far out the view is.
            box: {
              left: Math.min(a.x, b.x) - DOT_REACH,
              right: Math.max(a.x, b.x) + DOT_REACH,
              top: Math.min(a.y, b.y) - DOT_REACH,
              bottom: Math.max(a.y, b.y) + DOT_REACH,
            },
            width: pillWidth(group),
            height: PILL.height,
          });
        }
        candidates.sort((x, y) => (labels.get(y.key)?.count ?? 0) - (labels.get(x.key)?.count ?? 0));
        const placedPills = placeGroupLabels({
          candidates,
          area: { left: 0, right: W, top: TOP_BAR_ROOM, bottom: H - bottomRoom() },
          gap: PILL.gap,
        });
        for (const p of placedPills) pills.push({ key: p.key, x: p.left, y: p.top });
      }
      const nowCarded = scale > 0;
      const nowClustered = nowCarded && !!layout;
      if (nowCarded !== carded || nowClustered !== clustered) {
        carded = nowCarded;
        clustered = nowClustered;
        clusteredRef.current = nowClustered;
        // Under a card, a press pans the canvas; dragging a hidden dot would only move the card.
        sigma.setSetting("enableNodeDrag", !carded);
        sigma.refresh({ skipIndexation: true });
      }
      // The clicked document's card pops up by its dot, unless every card is already showing.
      let focus: { key: string; left: number; top: number; side: FocusSide } | null = null;
      const chosen = selectedRef.current;
      if (!nowCarded && hasCardsRef.current && chosen && graph.hasNode(chosen) && graph.getNodeAttribute(chosen, "kind") === "document") {
        const display = sigma.getNodeDisplayData(chosen);
        if (display) {
          const p = sigma.framedGraphToViewport(display);
          const r = sigma.scaleSize(display.size);
          const size = focusSizeRef.current;
          const placed = placeFocusCard({
            x: p.x,
            y: p.y,
            radius: r,
            width: size.width,
            height: size.height,
            gap: FOCUS_CARD_GAP,
            top: TOP_BAR_ROOM,
            bottom: bottomRoom(),
            stageWidth: W,
            stageHeight: H,
          });
          focus = { key: chosen, left: Math.round(placed.left), top: Math.round(placed.top), side: placed.side };
        }
      }
      const shown = scale > 0 ? cards : [];
      const transforms = new Map<string, string>();
      const cardScale = Math.round(scale * (phoneRef.current ? PHONE_CARD_SCALE : 1) * 1000) / 1000;
      for (const c of shown) transforms.set(`card:${c.key}`, `translate(${c.x - CARD_SIZE.width / 2}px, ${c.y - CARD_SIZE.height / 2}px) scale(${cardScale})`);
      // Over clustered cards, the hovered (or picked) card's links as dashed lines, centre to centre.
      const path = linkPath.current;
      if (path) {
        const from = clustered && focusKey ? shown.find((c) => c.key === focusKey) : undefined;
        const d = from
          ? shown
              .filter((c) => c.key !== from.key && graph.hasNode(c.key) && graph.areNeighbors(from.key, c.key))
              .map((c) => `M${from.x} ${from.y}L${c.x} ${c.y}`)
              .join("")
          : "";
        if (path.getAttribute("d") !== d) path.setAttribute("d", d);
      }
      for (const p of pills) transforms.set(`pill:${p.key}`, `translate(${p.x}px, ${p.y}px)`);
      if (focus) transforms.set("focus", `translate(${focus.left}px, ${focus.top}px)`);
      placer.place(transforms);
      const next: Overlay = {
        cards: shown.map((c) => c.key),
        pills: pills.map(({ key }) => key),
        focus: focus && { key: focus.key, side: focus.side },
      };
      const signature = JSON.stringify(next);
      if (signature === lastOverlay) return;
      lastOverlay = signature;
      setOverlay(next);
    };
    const scheduleOverlay = () => {
      if (!overlayFrame) {
        overlayFrame = requestAnimationFrame(() => {
          overlayFrame = 0;
          syncOverlay();
        });
      }
    };
    overlayRef.current = scheduleOverlay;

    // Dragging a clustered card: it follows the pointer and stays where it's let go, until the layout changes.
    let stopCardDrag: (() => void) | null = null;
    startDragRef.current = (key, clientX, clientY) => {
      const layout = cardLayoutRef.current;
      const start = clustered && layout ? (draggedRef.current.get(key) ?? layout.positions.get(key)) : undefined;
      if (!start) return false;
      // Where the card was before this drag, for it to go back to if it's let go over the chat box.
      const before = draggedRef.current.get(key);
      const drop = onDropRef.current ? chatDropTracker() : null;
      const box = element.getBoundingClientRect();
      const grab = sigma.viewportToGraph({ x: clientX - box.left, y: clientY - box.top });
      const offset = { x: start.x - grab.x, y: start.y - grab.y };
      const move = (event: PointerEvent) => {
        const rect = element.getBoundingClientRect();
        const at = sigma.viewportToGraph({ x: event.clientX - rect.left, y: event.clientY - rect.top });
        draggedRef.current.set(key, { x: at.x + offset.x, y: at.y + offset.y });
        drop?.move(event.clientX, event.clientY);
        scheduleOverlay();
      };
      const stop = (event?: PointerEvent) => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", stop);
        window.removeEventListener("pointercancel", stop);
        stopCardDrag = null;
        const dropped = !!drop?.end() && event?.type === "pointerup";
        if (dropped) {
          if (before) draggedRef.current.set(key, before);
          else draggedRef.current.delete(key);
          scheduleOverlay();
          onDropRef.current?.(key);
        }
      };
      stopCardDrag?.();
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", stop);
      window.addEventListener("pointercancel", stop);
      stopCardDrag = stop;
      return true;
    };

    // ---- The ambient layer ----------------------------------------------------------------
    // Every moving dot keeps an offset from its place, pulled home by a spring and pushed by a slow
    // drift, a wave rippling out from the middle, and the pointer.
    const motes = new Map<string, { ox: number; oy: number; vx: number; vy: number; phase: number }>();
    const moving = !reduced && graph.order <= MAX_MOVING;
    let ambientFrame = 0;
    // Sparks: now and then a dot in each group swells and sends out a ring, up to three at once and
    // out of step, never the same dot twice running, so every group looks alive. Keyed by the group's colour.
    const sparks = new Map<string, { key: string; start: number }[]>();
    const nextSpark = new Map<string, number>();
    const drawAmbient = (now: number) => {
      ambientFrame = 0;
      const canvas = ambientCanvas.current;
      const ctx = canvas?.getContext("2d");
      if (!canvas || !ctx) return;
      const { width: W, height: H } = sigma.getDimensions();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const th = themeRef.current;
      const found = matchesRef.current;
      const fresh = freshRef.current;
      const time = now / 1000;
      const at = now - cameraMovedAt > 350 ? pointer.current : null;
      let again = false;
      const subDots = 100 / sigma.getCamera().getState().ratio < SUB_DOTS_BELOW_PERCENT;
      const filteredOut = dimmedRef.current;
      const statuses = statusRef.current;
      const dimmedNode = (key: string) =>
        (!!focusKey && key !== focusKey && !graph.areNeighbors(key, focusKey)) || (!!found && !found.has(key)) || (!!filteredOut?.has(key) && key !== focusKey);
      const offscreen = (p: ViewportPoint, margin: number) => p.x < -margin || p.x > W + margin || p.y < -margin || p.y > H + margin;
      /** Steps one dot's offset; `push` scales how far the pointer moves it, (wx, wy) is the wave's pull. */
      const step = (id: string, phase: number, hx: number, hy: number, push: number, wx: number, wy: number) => {
        let m = motes.get(id);
        if (!m) motes.set(id, (m = { ox: 0, oy: 0, vx: 0, vy: 0, phase }));
        let tx = Math.sin(time * 0.55 + m.phase) * 1.3 + wx;
        let ty = Math.cos(time * 0.47 + m.phase * 1.3) * 1.3 + wy;
        if (at && push) {
          const dx = hx + m.ox - at.x;
          const dy = hy + m.oy - at.y;
          const d = Math.hypot(dx, dy) || 1;
          if (d < POINTER_REACH) {
            const f = (1 - d / POINTER_REACH) ** 2 * 22 * push;
            tx += (dx / d) * f;
            ty += (dy / d) * f;
          }
        }
        m.vx = (m.vx + (tx - m.ox) * 0.06) * 0.8;
        m.vy = (m.vy + (ty - m.oy) * 0.06) * 0.8;
        m.ox += m.vx;
        m.oy += m.vy;
        return m;
      };
      /** Where each dot was drawn this frame, for its pulse ring. */
      const drawnAt = new Map<string, ViewportPoint & { r: number }>();

      {
        const list: { key: string; p: ViewportPoint; r: number; color: string; z: number }[] = [];
        // Grouped, a document's dot never grows past half the room to its neighbour, less a gap, so the
        // dots of a group stay apart however far out the view is.
        const grouped = arrangementRef.current;
        let maxDocR = Infinity;
        if (grouped) {
          const origin = sigma.graphToViewport({ x: 0, y: 0 });
          const across = sigma.graphToViewport({ x: grouped.pitch ?? SPACING, y: 0 });
          maxDocR = Math.max(MIN_DOT_R, (Math.hypot(across.x - origin.x, across.y - origin.y) - DOT_GAP) / 2);
        }
        graph.forEachNode((key, attrs) => {
          if (carded && attrs.kind === "document") return;
          const display = sigma.getNodeDisplayData(key);
          const look = paint.get(key);
          if (!display || !look) return;
          const p = sigma.framedGraphToViewport(display);
          if (offscreen(p, 40)) return;
          const r = sigma.scaleSize(display.size);
          list.push({ key, p, r: attrs.kind === "document" ? Math.min(r, maxDocR * (look.z > 0 ? 1.3 : 1)) : r, color: look.color, z: look.z });
        });
        list.sort((a, b) => a.z - b.z);
        // Each group's next spark, once its last has faded and its pause is over.
        if (moving) {
          const members = new Map<string, string[]>();
          for (const { key } of list) {
            if (graph.getNodeAttribute(key, "kind") !== "document") continue;
            const group = graph.getNodeAttribute(key, "color") || "";
            const keys = members.get(group);
            if (keys) keys.push(key);
            else members.set(group, [key]);
          }
          for (const [group, keys] of members) {
            const all = sparks.get(group) ?? [];
            const live = all.filter((s) => time - s.start < SPARK_S);
            if (live.length !== all.length) sparks.set(group, live);
            const next = nextSpark.get(group);
            if (next === undefined) {
              // Groups start out of step with each other.
              nextSpark.set(group, time + Math.random() * 2);
              continue;
            }
            if (time < next || live.length >= SPARKS_PER_GROUP) continue;
            // A dot not sparking now, and not the one that sparked last, where the group has room for that.
            const last = all[all.length - 1]?.key;
            const busy = new Set(live.map((s) => s.key));
            let free = keys.filter((k) => !busy.has(k) && k !== last);
            if (!free.length) free = keys.filter((k) => !busy.has(k));
            if (!free.length) continue;
            const key = free[Math.floor(Math.random() * free.length)];
            sparks.set(group, [...live, { key, start: time }]);
            // The next one starts partway through this one, so up to three overlap without pulsing together.
            nextSpark.set(group, time + 0.5 + Math.random() * 1.2);
          }
        }
        const sparkOf = new Map<string, number>();
        for (const group of sparks.values()) {
          for (const { key, start } of group) {
            const t = (time - start) / SPARK_S;
            if (t >= 0 && t < 1) sparkOf.set(key, t);
          }
        }
        const cx = W / 2;
        const cy = H / 2;
        for (const { key, p, r, color } of list) {
          const seed = seedOf(key);
          let wave = 0;
          let wx = 0;
          let wy = 0;
          if (moving) {
            const dx = p.x - cx;
            const dy = p.y - cy;
            const d = Math.hypot(dx, dy) || 1;
            wave = Math.sin(time * 2.1 - d / 48);
            const amp = Math.min(1, d / 120) * 2.4;
            wx = (dx / d) * wave * amp;
            wy = (dy / d) * wave * amp;
          }
          const m = moving ? step(`n:${key}`, seed % 6.283, p.x, p.y, key === focusKey ? 0 : 0.35, wx, wy) : null;
          const x = p.x + (m?.ox ?? 0);
          const y = p.y + (m?.oy ?? 0);
          const swell = 1 + 0.16 * Math.max(0, wave);

          // New since the last visit: the dot breathes.
          const breathe = moving && fresh?.has(key) ? 1 + 0.18 * Math.sin(time * 3 + seed) : 1;
          // A spark: the dot swells a little and eases back, with a faint glow behind it.
          const sparkT = sparkOf.get(key);
          const rise = sparkT === undefined ? 0 : Math.sin(Math.PI * sparkT) ** 2;
          const radius = r * swell * breathe * (1 + 0.3 * rise);
          if (sparkT !== undefined) {
            ctx.globalAlpha = 0.14 * rise * (dimmedNode(key) ? 0.3 : 1);
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(x, y, radius * 1.9, 0, Math.PI * 2);
            ctx.fill();
          }
          // A long document's pages: small dots around it, in its colour, softer.
          const pages = subDots ? graph.getNodeAttribute(key, "pages") : 0;
          if (pages > 1) {
            ctx.globalAlpha = SUB_DOT_ALPHA * (dimmedNode(key) ? 0.3 : 1);
            ctx.fillStyle = color;
            ctx.beginPath();
            for (const o of subDotOffsets(pages, radius + 2)) {
              ctx.moveTo(x + o.x + SUB_DOT_RADIUS, y + o.y);
              ctx.arc(x + o.x, y + o.y, SUB_DOT_RADIUS, 0, Math.PI * 2);
            }
            ctx.fill();
          }
          ctx.globalAlpha = 1;
          if (statuses?.get(key) === "missing" && key !== focusKey) {
            // Missing from the case: an empty dashed outline where the item would be.
            ctx.strokeStyle = color;
            ctx.lineWidth = 1.5;
            ctx.setLineDash([3, 3]);
            ctx.beginPath();
            ctx.arc(x, y, Math.max(radius - 0.75, 2), 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
          } else {
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(x, y, radius, 0, Math.PI * 2);
            ctx.fill();
          }
          drawnAt.set(key, { x, y, r: radius });
          if (sparkT !== undefined) {
            // One thin ring in the dot's own colour, spreading out and fading, slowing as it goes.
            const k = 1 - (1 - sparkT) ** 2;
            ctx.strokeStyle = color;
            ctx.globalAlpha = (1 - k) * (dimmedNode(key) ? 0.12 : 0.45);
            ctx.lineWidth = 1.25;
            ctx.beginPath();
            ctx.arc(x, y, radius + 2 + k * 14, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
        if (moving) again = true;
      }

      // A local graph's centre: a steady gold outline, so it stands out without a name.
      const centre = centerRef.current;
      const centreSpot = centre ? drawnAt.get(centre) : undefined;
      if (centreSpot && !carded) {
        ctx.globalAlpha = 0.9;
        ctx.lineWidth = 2;
        ctx.strokeStyle = th.gold;
        ctx.beginPath();
        ctx.arc(centreSpot.x, centreSpot.y, centreSpot.r + 3, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Pulse rings: what needs the client (on the case map; else what's new), and the selected dot. Not under a card.
      if (!reduced && !carded) {
        const ringed = new Set(ringRef.current ?? fresh ?? []);
        const selected = selectedRef.current;
        if (selected) ringed.add(selected);
        ctx.lineWidth = 1.5;
        for (const key of ringed) {
          if (!graph.hasNode(key)) continue;
          let spot = drawnAt.get(key);
          if (!spot) {
            const display = sigma.getNodeDisplayData(key);
            if (!display || arrangementRef.current) continue;
            spot = { ...sigma.framedGraphToViewport(display), r: sigma.scaleSize(display.size) };
          }
          if (offscreen(spot, 40)) continue;
          const phase = (time * 0.45 + seedOf(key) / 997) % 1;
          ctx.globalAlpha = (1 - phase) * (dimmedNode(key) ? 0.15 : 0.55);
          const ringStatus = statuses?.get(key);
          ctx.strokeStyle = key === selected ? th.gold : ringStatus === "need" ? NEED_COLOR : graph.getNodeAttribute(key, "color") || th.gold;
          ctx.beginPath();
          ctx.arc(spot.x, spot.y, spot.r + 2 + phase * 18, 0, Math.PI * 2);
          ctx.stroke();
          again = true;
        }
      }
      ctx.globalAlpha = 1;
      if (again) scheduleAmbient();
    };
    const scheduleAmbient = () => {
      if (!ambientFrame) ambientFrame = requestAnimationFrame(drawAmbient);
    };
    ambientRef.current = scheduleAmbient;

    sigma.on("enterNode", ({ node }) => {
      hovered = node;
      light();
      element.style.cursor = "pointer";
    });
    sigma.on("leaveNode", () => {
      hovered = null;
      light();
      element.style.cursor = "";
    });
    sigma.on("clickNode", ({ node }) => onSelectRef.current(node));
    sigma.on("clickStage", () => onSelectRef.current(null));
    sigma.on("afterRender", () => {
      reportPosition(sigma);
      scheduleOverlay();
      scheduleAmbient();
    });

    let zoomFrame = 0;
    let lastPercent = 0;
    const reportZoom = () => {
      zoomFrame = 0;
      const percent = Math.round(100 / sigma.getCamera().getState().ratio);
      if (percent === lastPercent) return;
      lastPercent = percent;
      onZoomRef.current?.(percent);
    };
    reportZoom();
    const onCamera = () => {
      cameraMovedAt = performance.now();
      if (!zoomFrame) zoomFrame = requestAnimationFrame(reportZoom);
    };
    sigma.getCamera().on("updated", onCamera);

    let layout: FA2Layout | null = null;
    let stopTimer: ReturnType<typeof setTimeout> | undefined;
    let stopAnimation: (() => void) | null = null;
    const stopLayout = () => {
      if (stopTimer) clearTimeout(stopTimer);
      layout?.kill();
      layout = null;
    };
    /** Lets the dots settle by their links; with `frame`, the camera then frames where they settled
     * (they spread out as they settle, so framing them at the start leaves the case running off screen). */
    const runLayout = (scatter = false, frame = false) => {
      if (graph.order < 2 || arrangementRef.current) return;
      if (scatter) {
        const spread = 10 + Math.sqrt(graph.order) * 4;
        graph.forEachNode((key) => graph.mergeNodeAttributes(key, { x: (Math.random() - 0.5) * spread, y: (Math.random() - 0.5) * spread }));
      }
      if (reduced) {
        forceAtlas2.assign(graph, { iterations: 300, settings: fa2Settings(), getEdgeWeight: "weight" });
        if (frame) fitView(0);
        return;
      }
      stopLayout();
      layout = new FA2Layout(graph, {
        settings: fa2Settings(),
        getEdgeWeight: "weight",
        // The dragged dot stays under the pointer; the rest of the layout reacts to where it is.
        outputReducer: (key, attrs) => (key === dragging ? { ...attrs, x: graph.getNodeAttribute(key, "x"), y: graph.getNodeAttribute(key, "y") } : attrs),
      });
      layout.start();
      if (!dragging)
        stopTimer = setTimeout(() => {
          layout?.stop();
          if (frame) fitView(FIT_SETTLE_MS);
        }, burstMs(graph.order));
    };
    runLayoutRef.current = runLayout;

    /** Frames everything drawn (each group's block and the room its name pill takes above it, or every
     * dot when not grouped) inside the part of the canvas the bar, the greeting and the chat bar leave clear. */
    const fitView = (duration: number) => {
      const camera = sigma.getCamera();
      // The dots may just have moved: work out where they draw now.
      sigma.refresh();
      const { width: W, height: H } = sigma.getDimensions();
      const arrangement = arrangementRef.current;
      let left = Infinity;
      let right = -Infinity;
      let top = Infinity;
      let bottom = -Infinity;
      const take = (p: { x: number; y: number }) => {
        left = Math.min(left, p.x);
        right = Math.max(right, p.x);
        top = Math.min(top, p.y);
        bottom = Math.max(bottom, p.y);
      };
      const frame = arrangement?.boxes.length ? arrangement.frame : undefined;
      if (frame) {
        take(sigma.graphToViewport({ x: frame.x - frame.width / 2, y: frame.y + frame.height / 2 }));
        take(sigma.graphToViewport({ x: frame.x + frame.width / 2, y: frame.y - frame.height / 2 }));
      } else if (arrangement?.boxes.length) {
        for (const box of arrangement.boxes) {
          take(sigma.graphToViewport({ x: box.x - box.width / 2, y: box.y + box.height / 2 }));
          take(sigma.graphToViewport({ x: box.x + box.width / 2, y: box.y - box.height / 2 }));
        }
      } else {
        graph.forEachNode((_key, attrs) => {
          if (Number.isFinite(attrs.x) && Number.isFinite(attrs.y)) take(sigma.graphToViewport({ x: attrs.x, y: attrs.y }));
        });
      }
      if (!W || !H || !Number.isFinite(left)) {
        void camera.reset({ duration });
        return;
      }
      const inset = safeAreaRef.current?.() ?? { top: 0, right: 0, bottom: 0, left: 0 };
      // Each group's name pill sits over its block. Spaced for this screen, the frame already holds the
      // names; otherwise, room for the top row's names above the groups, and, where a row's group is
      // narrower than its name, for half the widest name either side.
      const boxes = frame ? 0 : (arrangement?.boxes.length ?? 0);
      const level = boxes ? PILL.height + PILL.gap + DOT_REACH : 0;
      const widest = boxes ? Math.max(0, ...groupLabelsRef.current.map(pillWidth)) : 0;
      const side = Math.min(widest / 2, W * FIT_SIDE_SHARE);
      const areaLeft = inset.left + FIT_MARGIN + side;
      const areaRight = W - inset.right - FIT_MARGIN - side;
      const areaTop = inset.top + FIT_MARGIN + level;
      const areaBottom = H - inset.bottom - FIT_MARGIN;
      const areaW = Math.max(MIN_FIT_ROOM, areaRight - areaLeft);
      const areaH = Math.max(MIN_FIT_ROOM, areaBottom - areaTop);
      const state = camera.getState();
      const factor = Math.max((right - left) / areaW, (bottom - top) / areaH, 1e-3);
      const ratio = Math.min(MAX_RATIO, Math.max(MIN_RATIO, state.ratio * factor));
      const applied = ratio / state.ratio;
      // The case's centre goes to the clear area's centre: shift the camera by that gap, at the new zoom.
      const centre = sigma.viewportToFramedGraph({ x: (left + right) / 2, y: (top + bottom) / 2 });
      const middle = sigma.viewportToFramedGraph({ x: W / 2, y: H / 2 });
      const target = sigma.viewportToFramedGraph({ x: W / 2 + ((areaLeft + areaRight) / 2 - W / 2), y: H / 2 + ((areaTop + areaBottom) / 2 - H / 2) });
      const next = { x: centre.x - (target.x - middle.x) * applied, y: centre.y - (target.y - middle.y) * applied, ratio };
      if (!duration) camera.setState(next);
      else void camera.animate(next, { duration });
    };
    fitRef.current = fitView;

    /** Grouped: every document glides to its cell, each name dot to the middle of the documents
     * that mention it. Back to Connections: the force layout takes over from where they are. */
    const arrange = (resetCamera: boolean) => {
      const arrangement = arrangementRef.current;
      appliedRef.current = arrangement;
      stopAnimation?.();
      stopAnimation = null;
      const camera = sigma.getCamera();
      const duration = reduced ? 0 : ARRANGE_MS;
      if (!arrangement) {
        runLayout(false, resetCamera);
        if (resetCamera) void camera.reset({ duration });
        scheduleOverlay();
        return;
      }
      stopLayout();
      const targets: Record<string, { x: number; y: number }> = {};
      graph.forEachNode((key) => {
        const p = arrangement.positions.get(key);
        if (p) targets[key] = { x: p.x, y: p.y };
      });
      graph.forEachNode((key, attrs) => {
        if (attrs.kind !== "entity") return;
        const around = graph.neighbors(key).flatMap((n) => (targets[n] ? [targets[n]] : []));
        if (around.length) targets[key] = { x: around.reduce((s, p) => s + p.x, 0) / around.length, y: around.reduce((s, p) => s + p.y, 0) / around.length };
      });
      if (!duration) {
        for (const [key, p] of Object.entries(targets)) graph.mergeNodeAttributes(key, p);
        if (resetCamera) fitView(0);
        scheduleOverlay();
        return;
      }
      stopAnimation = animateNodes(graph, targets, { duration, easing: "quadraticInOut" }, () => {
        stopAnimation = null;
        // Where the blocks end up is known only now: frame them clear of the controls.
        if (resetCamera) fitView(FIT_SETTLE_MS);
        scheduleOverlay();
      });
      if (resetCamera) void camera.reset({ duration });
    };
    arrangeRef.current = arrange;
    // A new canvas starts in place, framed; a rebuild keeps the camera where it was.
    arrange(appliedRef.current !== arrangementRef.current);
    light();

    // Dragging a dot over the chat box lights it; let go there, the dot goes back to where it was.
    let dotDrop: { tracker: ReturnType<typeof chatDropTracker>; from: Point; stop: () => void } | null = null;
    const startDotDrop = (node: string) => {
      dotDrop?.stop();
      if (!onDropRef.current) return;
      const tracker = chatDropTracker();
      const move = (event: PointerEvent) => tracker.move(event.clientX, event.clientY);
      window.addEventListener("pointermove", move);
      dotDrop = {
        tracker,
        from: { x: graph.getNodeAttribute(node, "x"), y: graph.getNodeAttribute(node, "y") },
        stop: () => {
          window.removeEventListener("pointermove", move);
          tracker.end();
        },
      };
    };
    sigma.on("nodeDragStart", ({ node }) => {
      startDotDrop(node);
      dragging = node;
      graph.setNodeAttribute(node, "fixed", true);
      light();
      element.style.cursor = "grabbing";
      runLayout();
    });
    sigma.on("nodeDragEnd", ({ node, event }) => {
      const drop = dotDrop;
      dotDrop = null;
      const at = screenPoint(event.original);
      const dropped = !!drop && drop.tracker.end(at?.x, at?.y) && graph.hasNode(node);
      drop?.stop();
      if (dropped && drop) {
        graph.mergeNodeAttributes(node, { x: drop.from.x, y: drop.from.y });
        // The pointer is over the chat box now, so sigma never sees it leave the dot: unlight it here.
        if (hovered === node) hovered = null;
        onDropRef.current?.(node);
      }
      dragging = null;
      if (graph.hasNode(node)) graph.setNodeAttribute(node, "fixed", false);
      light();
      element.style.cursor = hovered ? "pointer" : "";
      runLayout();
    });

    const resize = new ResizeObserver(() => sigma.resize());
    resize.observe(element);
    // A lost WebGL context switches to the list only if the browser doesn't give it back soon.
    const stopWatchingContext = watchContextLoss(element, () => onContextLostRef.current?.());

    return () => {
      stopWatchingContext();
      resize.disconnect();
      sigma.getCamera().removeListener("updated", onCamera);
      if (overlayFrame) cancelAnimationFrame(overlayFrame);
      overlayRef.current = null;
      fitRef.current = null;
      stopCardDrag?.();
      startDragRef.current = null;
      dotDrop?.stop();
      if (zoomFrame) cancelAnimationFrame(zoomFrame);
      if (ambientFrame) cancelAnimationFrame(ambientFrame);
      ambientRef.current = null;
      stopAnimation?.();
      stopLayout();
      runLayoutRef.current = null;
      lightRef.current = null;
      arrangeRef.current = null;
      hoverRef.current = null;
      graph.forEachNode((key, attrs) => saved.set(key, { x: attrs.x, y: attrs.y }));
      sigma.kill();
      sigmaRef.current = null;
      graphRef.current = null;
      lastPoint.current = "";
    };
    // `shape` stands for `data`: only a change in what's drawn rebuilds the canvas.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shape]);

  // New group colours repaint the dots where they are.
  useEffect(() => {
    if (paletteRef.current === palette) return;
    paletteRef.current = palette;
    const graph = graphRef.current;
    if (!graph) return;
    graph.updateEachNodeAttributes((_, attrs) => ({ ...attrs, color: dotColor(attrs.kind, attrs.group, palette) }));
    lastPoint.current = "";
    sigmaRef.current?.refresh({ skipIndexation: true });
    ambientRef.current?.();
  }, [palette]);

  // New marks start their rings; new statuses or filters repaint the dots.
  useEffect(() => {
    lastPoint.current = "";
    sigmaRef.current?.refresh({ skipIndexation: true });
    ambientRef.current?.();
  }, [freshIds, ringIds, statusOf, packIds, dimmed]);

  // A new grouping moves the dots (a rebuild in the same render has already done it).
  useEffect(() => {
    if (appliedRef.current !== arrangement) arrangeRef.current?.(true);
  }, [arrangement]);

  // A new theme, selection or look only needs the reducers run again.
  useEffect(() => {
    const sigma = sigmaRef.current;
    if (!sigma) return;
    lastPoint.current = "";
    lightRef.current?.();
    sigma.refresh({ skipIndexation: true });
  }, [theme, selectedId, centerId, matches, settings.nodeSize, settings.linkThickness]);

  // New forces lay the graph out again from where it is.
  const isFirstForces = useRef(true);
  useEffect(() => {
    if (isFirstForces.current) {
      isFirstForces.current = false;
      return;
    }
    runLayoutRef.current?.();
  }, [settings.centerForce, settings.repelForce, settings.linkForce]);

  // "Rearrange": scatter the dots and let them settle again; grouped, put them back in their cells.
  useEffect(() => {
    if (!rearrange) return;
    if (arrangementRef.current) arrangeRef.current?.(true);
    else runLayoutRef.current?.(true);
  }, [rearrange]);

  // Pans the camera to a searched-for or picked dot; the zoom stays as the viewer left it.
  useEffect(() => {
    const sigma = sigmaRef.current;
    if (!sigma || !focus) return;
    // With the cards in clusters, the picked card isn't where its (hidden) dot is.
    const layout = cardLayoutRef.current;
    const card = clusteredRef.current && layout ? cardPosition(focus.id, layout, draggedRef.current) : undefined;
    const target = card ? sigma.viewportToFramedGraph(sigma.graphToViewport(card)) : sigma.getNodeDisplayData(focus.id);
    if (!target) return;
    void sigma.getCamera().animate({ x: target.x, y: target.y }, { duration: prefersReducedMotion() ? 0 : 450 });
  }, [focus]);

  // A new card layout (another grouping, a new document) puts every card back in its place.
  useEffect(() => {
    draggedRef.current.clear();
    overlayRef.current?.();
  }, [cardLayout]);

  // The cards sit over sigma's own layer, so they hand it the wheel (zoom) and a press (pan) as if
  // the pointer were on the canvas. A press that doesn't move is still a click on the card.
  const press = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    const layer = cardLayer.current;
    if (!layer) return;
    const target = () => sigmaRef.current?.getMouseLayer() ?? null;
    const onWheel = (event: WheelEvent) => {
      const mouse = target();
      if (!mouse) return;
      event.preventDefault();
      mouse.dispatchEvent(new WheelEvent("wheel", event));
    };
    const onPointerDown = (event: PointerEvent) => {
      press.current = { x: event.clientX, y: event.clientY };
      // Touch goes through sigma's touch handling (below), not its pointer handling.
      if (event.pointerType === "touch" || event.button !== 0) return;
      // A mouse press on a clustered card drags that card; elsewhere it pans. Touch always pans,
      // so a finger on a crowded cluster can still move the view.
      const key = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-card]")?.dataset.card : undefined;
      if (key && startDragRef.current?.(key, event.clientX, event.clientY)) return;
      target()?.dispatchEvent(new PointerEvent("pointerdown", event));
    };
    const onTouchStart = (event: TouchEvent) => {
      const mouse = target();
      if (!mouse || typeof TouchEvent === "undefined") return;
      try {
        mouse.dispatchEvent(
          new TouchEvent("touchstart", {
            bubbles: true,
            cancelable: true,
            touches: [...event.touches],
            targetTouches: [...event.targetTouches],
            changedTouches: [...event.changedTouches],
          }),
        );
      } catch {
        // A browser that can't build touch events: the cards still open on a tap.
      }
    };
    layer.addEventListener("wheel", onWheel, { passive: false });
    layer.addEventListener("pointerdown", onPointerDown);
    layer.addEventListener("touchstart", onTouchStart, { passive: true });
    return () => {
      layer.removeEventListener("wheel", onWheel);
      layer.removeEventListener("pointerdown", onPointerDown);
      layer.removeEventListener("touchstart", onTouchStart);
    };
  }, []);

  const zoom = (action: "in" | "out" | "fit") => {
    const camera = sigmaRef.current?.getCamera();
    if (!camera) return;
    const duration = prefersReducedMotion() ? 0 : 250;
    if (action === "in") void camera.zoomIn({ duration });
    else if (action === "out") void camera.zoomOut({ duration });
    else if (fitRef.current) fitRef.current(prefersReducedMotion() ? 0 : 350);
    else void camera.reset({ duration });
  };

  /** Flies to one item at `percent` zoom: to its card where the cards sit in clusters at that zoom. Whether
   * they do is known only once there (too many in view, or too small to read, and the dots stay), so if they
   * don't, it settles on the item's dot instead. */
  const flyTo = (key: string, percent: number = CARDS_FROM_PERCENT) => {
    const sigma = sigmaRef.current;
    if (!sigma || !sigma.getGraph().hasNode(key)) return;
    const ratio = Math.min(MAX_RATIO, Math.max(MIN_RATIO, 100 / percent));
    const layout = cardLayoutRef.current;
    const carded = hasCardsRef.current && !!layout && !!arrangement && percent >= CARDS_FROM_PERCENT;
    const card = carded ? cardPosition(key, layout, draggedRef.current) : undefined;
    const target = card ? sigma.viewportToFramedGraph(sigma.graphToViewport(card)) : sigma.getNodeDisplayData(key);
    if (!target) return;
    const camera = sigma.getCamera();
    const reduced = prefersReducedMotion();
    const settle = () => {
      if (!card || clusteredRef.current || sigmaRef.current !== sigma || !sigma.getGraph().hasNode(key)) return;
      // Only if the camera is still where this flight left it (no later flight, no pan or zoom since).
      const at = camera.getState();
      if (Math.abs(at.x - target.x) > 1e-6 || Math.abs(at.y - target.y) > 1e-6 || Math.abs(at.ratio - ratio) > 1e-6) return;
      const dot = sigma.getNodeDisplayData(key);
      if (!dot) return;
      if (reduced) camera.setState({ x: dot.x, y: dot.y });
      else void camera.animate({ x: dot.x, y: dot.y }, { duration: 250 });
    };
    // The overlay works out the cards on the frame after the camera stops.
    const afterOverlay = () => window.requestAnimationFrame(() => window.requestAnimationFrame(settle));
    if (reduced) {
      camera.setState({ x: target.x, y: target.y, ratio });
      afterOverlay();
    } else void camera.animate({ x: target.x, y: target.y, ratio }, { duration: FLY_MS }).then(afterOverlay);
  };

  useLayoutEffect(() => {
    if (!zoomRef) return;
    zoomRef.current = { zoomIn: () => zoom("in"), zoomOut: () => zoom("out"), fit: () => zoom("fit"), flyTo };
    return () => {
      zoomRef.current = null;
    };
  });

  /** Frames one group's block. */
  const zoomToGroup = (key: string) => {
    const sigma = sigmaRef.current;
    if (!sigma || !arrangement) return;
    // While the cards show in clusters, the pill sits on the cluster, so that's what to frame.
    const clustered = clusteredRef.current && !!cardLayoutRef.current;
    const box = groupFrame(key, arrangement.boxes, clustered ? cardLayoutRef.current!.boxes : null);
    if (!box) return;
    const a = sigma.graphToViewport({ x: box.x - box.width / 2, y: box.y + box.height / 2 });
    const b = sigma.graphToViewport({ x: box.x + box.width / 2, y: box.y - box.height / 2 });
    const centre = sigma.viewportToFramedGraph({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    const { width: W, height: H } = sigma.getDimensions();
    const camera = sigma.getCamera();
    const fit = Math.max(Math.abs(b.x - a.x) / (W * 0.85), Math.abs(b.y - a.y) / (H * 0.75));
    // Framing a cluster never zooms out so far that its cards turn back into dots.
    const widest = clustered ? Math.min(MAX_RATIO, 100 / CARDS_FROM_PERCENT) : MAX_RATIO;
    void camera.animate({ x: centre.x, y: centre.y, ratio: Math.min(widest, Math.max(MIN_RATIO, camera.getState().ratio * fit)) }, { duration: prefersReducedMotion() ? 0 : 450 });
  };

  const labelsByKey = new Map(groupLabels.map((g) => [g.key, g]));
  const shownCards = renderCard ? overlay.cards : [];

  return (
    <div
      className={`relative ${introHold ? "pointer-events-none opacity-0" : growing ? "graph-canvas-in" : ""} ${className ?? ""}`}
      onAnimationEnd={(event) => {
        if (event.target === event.currentTarget) setGrowing(false);
      }}
      onPointerMove={(event) => {
        const box = event.currentTarget.getBoundingClientRect();
        pointer.current = { x: event.clientX - box.left, y: event.clientY - box.top };
        ambientRef.current?.();
      }}
      onPointerLeave={() => {
        pointer.current = null;
        ambientRef.current?.();
      }}
    >
      <div className="relative size-full">
        <div ref={container} role="img" aria-label={label} className="size-full" />
        <canvas ref={ambientCanvas} aria-hidden className="pointer-events-none absolute inset-0 size-full" />
      </div>
      <div ref={cardLayer} className="pointer-events-none absolute inset-0 z-[1] overflow-hidden">
        <svg aria-hidden className="absolute inset-0 size-full overflow-visible">
          <path ref={linkPath} fill="none" stroke={LINK_GOLD} strokeWidth={1.5} strokeDasharray={LINK_DASH} strokeLinecap="round" />
        </svg>
        {shownCards.map((key) => {
          const selected = key === selectedId;
          const focused = key === look.focus;
          const linked = look.linked.has(key);
          const cardLook: CardLook = {
            selected,
            focused,
            linked,
            dimmed: (!!look.focus && !focused && !linked && !selected) || (!!matches && !matches.has(key) && !selected) || (!!dimmed?.has(key) && !selected && !focused),
          };
          return (
            <button
              key={key}
              ref={placer.ref(`card:${key}`)}
              data-card={key}
              type="button"
              aria-label={labelOf.get(key)}
              aria-pressed={selected}
              onClick={(event) => {
                const from = press.current;
                press.current = null;
                // A press that became a pan is not a click.
                if (from && Math.hypot(event.clientX - from.x, event.clientY - from.y) > 5) return;
                onSelect(key);
              }}
              onMouseEnter={() => hoverRef.current?.(key)}
              onMouseLeave={() => hoverRef.current?.(null)}
              onFocus={() => hoverRef.current?.(key)}
              onBlur={() => hoverRef.current?.(null)}
              // Each card is its own layer, laid out and painted once: moving the camera only moves layers.
              className="pointer-events-auto absolute left-0 top-0 cursor-pointer rounded-2xl [contain:strict] will-change-transform focus-visible:outline-2 focus-visible:outline-offset-2"
              style={{
                width: CARD_SIZE.width,
                height: CARD_SIZE.height,
                zIndex: focused ? 3 : selected ? 2 : linked ? 1 : 0,
              }}
            >
              {/* Each card bobs gently on its own rhythm, so the zoomed-in case feels afloat. */}
              <div className="graph-float size-full" style={floatStyle(key)}>
                {renderCard?.(key, cardLook)}
              </div>
            </button>
          );
        })}
        {overlay.focus && (renderFocus || renderCard) && (
          <div
            ref={placer.ref("focus")}
            aria-hidden
            className="absolute left-0 top-0 z-[5] will-change-transform"
            style={{ width: focusSize.width, height: focusSize.height }}
          >
            <div key={overlay.focus.key} className="graph-card-pop size-full" style={{ transformOrigin: FOCUS_ORIGIN[overlay.focus.side] }}>
              <div className="graph-float size-full" style={floatStyle(overlay.focus.key)}>
                {renderFocus
                  ? renderFocus(overlay.focus.key)
                  : renderCard?.(overlay.focus.key, { selected: true, focused: true, linked: false, dimmed: false })}
              </div>
            </div>
          </div>
        )}
        {overlay.pills.map((key) => {
          const group = labelsByKey.get(key);
          if (!group) return null;
          return (
            <button
              key={key}
              ref={placer.ref(`pill:${key}`)}
              type="button"
              onClick={() => zoomToGroup(key)}
              title={t("Zoom to {name}", { name: group.label })}
              className="graph-pill-in pointer-events-auto absolute left-0 top-0 z-[4] flex max-w-64 items-center gap-1.5 whitespace-nowrap rounded-lg border border-line bg-surface px-2.5 py-1 text-xs font-semibold shadow-sm will-change-transform hover:border-gold"
            >
              <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: colorAt(palette, group.color) || theme.muted }} />
              <span className="truncate">{group.label}</span>
              <span className="font-normal text-ink-2">{group.count}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
