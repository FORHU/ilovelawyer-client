"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, ChevronRight, Maximize, Minus, MoreHorizontal, Plus, RotateCcw, Search, Settings2, Shuffle, X } from "lucide-react";
import { useT } from "@/components/site/language-provider";
import type { DocumentGraph, EntityType, LinkKind } from "@/lib/documents/graph";
import { entityTypesIn, kindsIn } from "@/lib/documents/graph-view";
import {
  DEFAULT_GRAPH_SETTINGS,
  GRAPH_SETTING_RANGES,
  GRAPH_SETTINGS_STORAGE_KEY,
  parseGraphSettings,
  type GraphDisplaySettings,
} from "@/lib/documents/graph-settings";
import {
  COLOR_SLOTS,
  COLOR_TEMPLATES,
  DEFAULT_GRAPH_COLORS,
  READY_TEMPLATES,
  colorAt,
  paletteOf,
  withSlotColor,
  type ColorTemplate,
} from "@/lib/documents/graph-colors";
import { entityTypeLabel, groupLabel, linkKindLabel } from "./labels";
import { useGraphColors } from "./palette";
import { useStoredSetting } from "./stored-setting";

// Every control of the graph in one floating pill, top centre: a local graph's way back and depth,
// Group by, zoom (out, the level, in, fit the whole case) and More, which holds the search, the
// settings (a panel of folding sections under the bar: Filters, Groups, Colors, Display, Forces) and
// Rearrange.

/** What the viewer has chosen. Kinds are kept as the hidden ones, so a kind that appears later shows. */
export interface ToolbarState {
  hiddenKinds: ReadonlySet<LinkKind>;
  hideOrphans: boolean;
  entityTypes: ReadonlySet<EntityType>;
  query: string;
}

export const INITIAL_TOOLBAR: ToolbarState = { hiddenKinds: new Set(), hideOrphans: false, entityTypes: new Set(), query: "" };

function toggled<T>(set: ReadonlySet<T>, value: T): Set<T> {
  const next = new Set(set);
  if (next.has(value)) next.delete(value);
  else next.add(value);
  return next;
}

/** The display and force settings, kept in this browser like Obsidian's. */
export function useGraphSettings(): [GraphDisplaySettings, (settings: GraphDisplaySettings) => void] {
  return useStoredSetting(GRAPH_SETTINGS_STORAGE_KEY, parseGraphSettings);
}

/** An Obsidian-style on/off switch. */
function Toggle({ checked, onChange, children }: { checked: boolean; onChange: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onChange}
      className="flex min-h-10 w-full items-center justify-between gap-3 rounded-md text-left focus-visible:outline-2"
    >
      <span>{children}</span>
      <span aria-hidden className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${checked ? "bg-gold" : "bg-line-input"}`}>
        <span className={`absolute top-0.5 size-4 rounded-full bg-surface shadow transition-[left] ${checked ? "left-[18px]" : "left-0.5"}`} />
      </span>
    </button>
  );
}

function Slider({ name, value, setting, onChange }: { name: string; value: number; setting: keyof GraphDisplaySettings; onChange: (value: number) => void }) {
  const range = GRAPH_SETTING_RANGES[setting];
  return (
    <label className="block py-1.5">
      <span className="block text-ink-2">{name}</span>
      <input
        type="range"
        min={range.min}
        max={range.max}
        step={range.step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="mt-1 h-6 w-full cursor-pointer accent-[var(--color-gold)]"
      />
    </label>
  );
}

function Section({ title, open, onToggle, children }: { title: string; open: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <section className="border-t border-line first:border-t-0">
      <h3>
        <button type="button" aria-expanded={open} onClick={onToggle} className="flex min-h-11 w-full items-center gap-1.5 px-3 font-semibold hover:text-ink">
          <ChevronRight aria-hidden className={`size-4 text-ink-2 transition-transform ${open ? "rotate-90" : ""}`} />
          {title}
        </button>
      </h3>
      {open && <div className="px-3 pb-3">{children}</div>}
    </section>
  );
}

type SectionName = "filters" | "groups" | "colors" | "display" | "forces";

const TEMPLATES: ColorTemplate[] = [...READY_TEMPLATES, "custom"];

function templateName(t: ReturnType<typeof useT>, template: ColorTemplate): string {
  switch (template) {
    case "classic":
      return t("Classic");
    case "vivid":
      return t("Vivid");
    case "soft":
      return t("Soft");
    case "earth":
      return t("Earth");
    case "ocean":
      return t("Ocean");
    case "colorblind":
      return t("Color-blind safe");
    case "custom":
      return t("Custom");
  }
}

/** A round swatch that opens the browser's colour picker. */
function ColorSwatch({ color, label, onChange }: { color: string; label: string; onChange: (color: string) => void }) {
  return (
    <span
      className="relative size-7 shrink-0 rounded-full border border-line-input shadow-sm focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-gold"
      style={{ background: color }}
    >
      <input
        type="color"
        value={color}
        onChange={(event) => onChange(event.target.value)}
        aria-label={label}
        title={label}
        className="absolute inset-0 size-full cursor-pointer rounded-full opacity-0"
      />
    </span>
  );
}

/** What the zoom buttons do, and the zoom level they show. */
export interface GraphZoom {
  percent: number;
  zoomIn: () => void;
  zoomOut: () => void;
  fit: () => void;
  /** Flies the camera to one item, at the card zoom (180%) unless `percent` says otherwise. */
  flyTo?: (key: string, percent?: number) => void;
}

function Divider({ className = "" }: { className?: string }) {
  return <span aria-hidden className={`mx-1 h-6 w-px shrink-0 bg-line ${className}`} />;
}

const ROUND = "grid size-11 shrink-0 place-items-center rounded-full text-ink-2 hover:bg-subtle hover:text-ink focus-visible:outline-2";

/** The bar of controls over the canvas, and the settings panel its gear opens. */
export function GraphToolbar({
  graph,
  state,
  onChange,
  found,
  onFindFirst,
  settings,
  onSettingsChange,
  onRearrange,
  onPickGroup,
  lead,
  groupBy,
  filters,
  zoom,
  shifted = false,
  selection,
  colorGroups,
}: {
  graph: DocumentGraph;
  state: ToolbarState;
  onChange: (state: ToolbarState) => void;
  /** How many dots match the search; null when nothing is searched. */
  found: number | null;
  onFindFirst: () => void;
  settings: GraphDisplaySettings;
  onSettingsChange: (settings: GraphDisplaySettings) => void;
  onRearrange: () => void;
  /** Searching a group's first document from its row. */
  onPickGroup: (documentId: string) => void;
  /** First in the bar, e.g. a local graph's way back and its depth. */
  lead?: ReactNode;
  /** The "Group by" menu, first in the bar. */
  groupBy?: ReactNode;
  /** Quick filters (the case map's Needs you and Today), after Group by. */
  filters?: ReactNode;
  /** The zoom buttons' actions and level. */
  zoom?: GraphZoom;
  /** A panel is open on the right: the bar centres on the space left of it. */
  /** A panel is open on the right: the item panel (true) or the narrower assistant panel. */
  shifted?: boolean | "assistant";
  /** The selected dot's pill, under the bar. */
  selection?: ReactNode;
  /** The groups drawn now, by name and colour place; the graph's own groups when not given. */
  colorGroups?: { label: string; color: number }[];
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const more = useRef<HTMLDivElement>(null);
  const moreButton = useRef<HTMLButtonElement>(null);
  // More closes on a press outside it or Esc; a search being typed keeps it open.
  useEffect(() => {
    if (!moreOpen) return;
    const away = (event: PointerEvent) => {
      if (!more.current?.contains(event.target as Node)) setMoreOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) {
        setMoreOpen(false);
        moreButton.current?.focus();
      }
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", escape);
    };
  }, [moreOpen]);
  const [sections, setSections] = useState<Set<SectionName>>(new Set(["filters"]));
  const flip = (name: SectionName) => setSections((current) => toggled(current, name));
  const kinds = kindsIn(graph);
  const entityTypes = entityTypesIn(graph);
  const { communities } = graph.attributes;
  const filtering = state.hiddenKinds.size > 0 || state.hideOrphans || state.entityTypes.size > 0;
  const set = (patch: Partial<GraphDisplaySettings>) => onSettingsChange({ ...settings, ...patch });
  const [colors, setColors] = useGraphColors();
  const palette = paletteOf(colors);
  // Each colour place in use, with the names of the groups drawn in it.
  const slots = new Map<number, string[]>();
  for (const group of colorGroups ?? communities.map((c, i) => ({ label: groupLabel(t, c.label, i), color: i }))) {
    if (group.color < 0) continue;
    const slot = group.color % COLOR_SLOTS;
    slots.set(slot, [...(slots.get(slot) ?? []), group.label]);
  }
  const usedSlots = [...slots.keys()].sort((a, b) => a - b);

  // One field in the bar, no border of its own: a search icon, the input, and a clear button once something is typed.
  const search = (
    <div className="relative flex h-11 w-full min-w-0 items-center rounded-full bg-subtle transition-colors focus-within:ring-2 focus-within:ring-gold/40">
      <Search aria-hidden className="pointer-events-none absolute left-3 size-4 text-ink-2" />
      <input
        type="search"
        value={state.query}
        onChange={(event) => onChange({ ...state, query: event.target.value })}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            onFindFirst();
          } else if (event.key === "Escape" && state.query) {
            event.preventDefault();
            onChange({ ...state, query: "" });
          }
        }}
        placeholder={t("Search documents and names")}
        aria-label={t("Search documents and names")}
        className={`h-full w-full min-w-0 text-ellipsis bg-transparent pl-9 text-sm outline-none placeholder:text-ink-2 placeholder:text-ellipsis [&::-webkit-search-cancel-button]:appearance-none ${found != null ? "pr-32" : "pr-9"}`}
      />
      {/* The count sits in the field, so it never covers a group's name under the bar. Read out as it changes. */}
      {found != null && (
        <span role="status" className="pointer-events-none absolute right-10 whitespace-nowrap text-xs text-ink-2">
          {found === 0 ? t("Nothing found") : t("{count} found", { count: String(found) })}
        </span>
      )}
      {state.query && (
        <button
          type="button"
          onClick={() => onChange({ ...state, query: "" })}
          aria-label={t("Clear search")}
          title={t("Clear search")}
          className="absolute right-2 grid size-7 place-items-center rounded-full text-ink-2 hover:bg-surface hover:text-ink"
        >
          <X aria-hidden className="size-3.5" />
        </button>
      )}
    </div>
  );

  const centre =
    shifted === "assistant" ? "left-1/2 min-[760px]:left-[calc((100%-380px)/2)]" : shifted ? "left-1/2 min-[760px]:left-[calc((100%-460px)/2)]" : "left-1/2";
  return (
    <>
      {/* The bar, top centre. */}
      <div
        role="toolbar"
        aria-label={t("Graph controls")}
        data-graph-chrome="top"
        className={`absolute top-3 z-10 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-0.5 rounded-full border border-line bg-surface p-1.5 shadow-[0_8px_24px_-14px_rgba(0,0,0,0.45)] transition-[left] duration-500 ${centre}`}
      >
        {lead && (
          <>
            {lead}
            <Divider />
          </>
        )}
        {groupBy && (
          <>
            {groupBy}
            <Divider />
          </>
        )}
        {filters && (
          <>
            {filters}
            <Divider />
          </>
        )}
        {zoom && (
          <>
            <button type="button" onClick={zoom.zoomOut} aria-label={t("Zoom out")} title={t("Zoom out")} className={`${ROUND} hidden min-[760px]:grid`}>
              <Minus aria-hidden className="size-4" />
            </button>
            <span aria-live="polite" className="hidden min-w-12 text-center text-xs tabular-nums text-ink-2 min-[760px]:block">
              {zoom.percent}%
            </span>
            <button type="button" onClick={zoom.zoomIn} aria-label={t("Zoom in")} title={t("Zoom in")} className={`${ROUND} hidden min-[760px]:grid`}>
              <Plus aria-hidden className="size-4" />
            </button>
            <button
              type="button"
              onClick={zoom.fit}
              title={t("Fit whole case")}
              className="flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-ink-2 hover:bg-subtle hover:text-ink focus-visible:outline-2"
            >
              <Maximize aria-hidden className="size-4" />
              <span className="hidden md:inline">{t("Fit whole case")}</span>
              <span className="sr-only md:hidden">{t("Fit whole case")}</span>
            </button>
            <Divider />
          </>
        )}
        <div ref={more} className="relative">
          <button
            ref={moreButton}
            type="button"
            onClick={() => setMoreOpen((o) => !o)}
            aria-expanded={moreOpen}
            aria-haspopup="dialog"
            aria-label={t("More")}
            title={t("More")}
            className={`${ROUND} relative ${moreOpen ? "bg-subtle text-ink" : ""}`}
          >
            <MoreHorizontal aria-hidden className="size-5" />
            {(filtering || state.query) && <span aria-hidden className="absolute right-2 top-2 size-2 rounded-full bg-gold" />}
          </button>
          {moreOpen && (
            <div
              role="dialog"
              aria-label={t("More")}
              className="absolute right-0 top-full z-20 mt-3 flex w-[min(20rem,calc(100vw-2rem))] flex-col gap-1 rounded-2xl border border-line bg-surface p-2 text-sm shadow-lg"
            >
              {search}
              {zoom && (
                // Under 760px the zoom steps live here; the bar keeps Fit.
                <div className="flex min-h-11 items-center gap-1 rounded-xl px-1 min-[760px]:hidden">
                  <span className="flex-1 px-2 text-ink-2">{t("Zoom")}</span>
                  <button type="button" onClick={zoom.zoomOut} aria-label={t("Zoom out")} title={t("Zoom out")} className={ROUND}>
                    <Minus aria-hidden className="size-4" />
                  </button>
                  <span className="min-w-12 text-center text-xs tabular-nums text-ink-2">{zoom.percent}%</span>
                  <button type="button" onClick={zoom.zoomIn} aria-label={t("Zoom in")} title={t("Zoom in")} className={ROUND}>
                    <Plus aria-hidden className="size-4" />
                  </button>
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  setOpen((o) => !o);
                  setMoreOpen(false);
                }}
                aria-expanded={open}
                className="flex min-h-11 items-center gap-2.5 rounded-xl px-3 text-left hover:bg-subtle focus-visible:outline-2"
              >
                <Settings2 aria-hidden className="size-4 text-ink-2" />
                <span className="flex-1">{open ? t("Close graph settings") : t("Open graph settings")}</span>
                {filtering && <span aria-hidden className="size-2 rounded-full bg-gold" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  onRearrange();
                  setMoreOpen(false);
                }}
                className="flex min-h-11 items-center gap-2.5 rounded-xl px-3 text-left hover:bg-subtle focus-visible:outline-2"
              >
                <Shuffle aria-hidden className="size-4 text-ink-2" />
                {t("Rearrange")}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Under the bar: the selection's pill, beneath the bar's menus (More, Group by) where they open over it. */}
      {selection && (
        <div
          className={`absolute top-[4.75rem] z-[9] flex w-max max-w-[calc(100%-1.5rem)] -translate-x-1/2 flex-col items-center gap-2 transition-[left] duration-500 ${centre}`}
        >
          {selection}
        </div>
      )}

      {open && (
        <aside
          aria-label={t("Graph settings")}
          className="absolute right-3 top-[4.75rem] z-10 flex max-h-[calc(100%-5.5rem)] w-[min(18rem,calc(100%-1.5rem))] flex-col overflow-hidden rounded-2xl border border-line bg-surface text-sm shadow-lg"
        >
          <div className="flex items-center justify-end gap-1 border-b border-line px-1">
            <button
              type="button"
              onClick={() => {
                onSettingsChange(DEFAULT_GRAPH_SETTINGS);
                setColors(DEFAULT_GRAPH_COLORS);
                onChange({ ...INITIAL_TOOLBAR, query: state.query });
              }}
              aria-label={t("Restore defaults")}
              title={t("Restore defaults")}
              className="grid size-10 place-items-center rounded-md text-ink-2 hover:text-ink"
            >
              <RotateCcw aria-hidden className="size-4" />
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={t("Close graph settings")}
              title={t("Close graph settings")}
              className="grid size-10 place-items-center rounded-md text-ink-2 hover:text-ink"
            >
              <X aria-hidden className="size-4" />
            </button>
          </div>
          <div className="overflow-y-auto">
            <Section title={t("Filters")} open={sections.has("filters")} onToggle={() => flip("filters")}>
              <Toggle checked={!state.hideOrphans} onChange={() => onChange({ ...state, hideOrphans: !state.hideOrphans })}>
                {t("Documents with no links")}
              </Toggle>
              {kinds.length > 0 && (
                <fieldset className="mt-2">
                  <legend className="text-xs font-medium uppercase tracking-wide text-ink-2">{t("Links to show")}</legend>
                  {kinds.map((kind) => (
                    <Toggle key={kind} checked={!state.hiddenKinds.has(kind)} onChange={() => onChange({ ...state, hiddenKinds: toggled(state.hiddenKinds, kind) })}>
                      {linkKindLabel(t, kind)}
                    </Toggle>
                  ))}
                </fieldset>
              )}
              <fieldset className="mt-2">
                <legend className="text-xs font-medium uppercase tracking-wide text-ink-2">{t("Names as dots")}</legend>
                {entityTypes.length ? (
                  entityTypes.map((type) => (
                    <Toggle key={type} checked={state.entityTypes.has(type)} onChange={() => onChange({ ...state, entityTypes: toggled(state.entityTypes, type) })}>
                      {entityTypeLabel(t, type)}
                    </Toggle>
                  ))
                ) : (
                  <p className="mt-1 text-ink-2">{t("No names found in these documents yet.")}</p>
                )}
                <p className="mt-1 text-xs text-ink-2">{t("Only names in two or more documents are drawn.")}</p>
              </fieldset>
            </Section>

            <Section title={t("Groups")} open={sections.has("groups")} onToggle={() => flip("groups")}>
              {communities.length ? (
                <ul className="space-y-1">
                  {communities.map((group, i) => {
                    const first = graph.nodes.find((n) => n.attributes.community === group.id);
                    return (
                      <li key={group.id}>
                        <button
                          type="button"
                          disabled={!first}
                          onClick={() => first && onPickGroup(first.key)}
                          className="flex min-h-10 w-full items-center gap-2 rounded-md px-1 text-left hover:bg-subtle"
                        >
                          <span aria-hidden className="inline-block size-3 shrink-0 rounded-full" style={{ background: colorAt(palette, i) }} />
                          <span className="min-w-0 flex-1 truncate">{groupLabel(t, group.label, i)}</span>
                          <span className="text-ink-2">{group.size}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-ink-2">{t("No groups yet.")}</p>
              )}
            </Section>

            <Section title={t("Colors")} open={sections.has("colors")} onToggle={() => flip("colors")}>
              <div role="radiogroup" aria-label={t("Color template")} className="space-y-1">
                {TEMPLATES.map((template) => {
                  const on = colors.template === template;
                  const swatches = template === "custom" ? colors.custom : COLOR_TEMPLATES[template];
                  return (
                    <button
                      key={template}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => setColors({ ...colors, template })}
                      className={`flex min-h-10 w-full items-center gap-2.5 rounded-lg border px-2 text-left focus-visible:outline-2 ${
                        on ? "border-gold bg-subtle" : "border-transparent hover:bg-subtle"
                      }`}
                    >
                      <span aria-hidden className="flex shrink-0 -space-x-1">
                        {swatches.slice(0, 6).map((color, i) => (
                          <span key={i} className="size-3.5 rounded-full ring-2 ring-surface" style={{ background: color }} />
                        ))}
                      </span>
                      <span className="min-w-0 flex-1 truncate">{templateName(t, template)}</span>
                      {on && <Check aria-hidden className="size-4 shrink-0 text-gold" />}
                    </button>
                  );
                })}
              </div>
              <fieldset className="mt-3">
                <legend className="text-xs font-medium uppercase tracking-wide text-ink-2">{t("Group colors")}</legend>
                {usedSlots.length ? (
                  <ul className="mt-1 space-y-1">
                    {usedSlots.map((slot) => {
                      const names = (slots.get(slot) ?? []).join(", ");
                      return (
                        <li key={slot} className="flex min-h-10 items-center gap-2.5 px-1">
                          <ColorSwatch
                            color={palette[slot]}
                            label={t("Color for {name}", { name: names })}
                            onChange={(color) => setColors(withSlotColor(colors, slot, color))}
                          />
                          <span className="min-w-0 flex-1 truncate" title={names}>
                            {names}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <div className="mt-2 grid grid-cols-5 gap-2">
                    {palette.map((color, slot) => (
                      <ColorSwatch
                        key={slot}
                        color={color}
                        label={t("Color {number}", { number: String(slot + 1) })}
                        onChange={(next) => setColors(withSlotColor(colors, slot, next))}
                      />
                    ))}
                  </div>
                )}
                <p className="mt-2 text-xs text-ink-2">{t("Changing a color saves your own set as Custom.")}</p>
              </fieldset>
            </Section>

            <Section title={t("Display")} open={sections.has("display")} onToggle={() => flip("display")}>
              <Slider name={t("Node size")} setting="nodeSize" value={settings.nodeSize} onChange={(nodeSize) => set({ nodeSize })} />
              <Slider name={t("Link thickness")} setting="linkThickness" value={settings.linkThickness} onChange={(linkThickness) => set({ linkThickness })} />
              <button
                type="button"
                onClick={onRearrange}
                className="mt-2 min-h-10 w-full rounded-md border border-line-input bg-surface font-medium hover:bg-subtle"
              >
                {t("Rearrange")}
              </button>
            </Section>

            <Section title={t("Forces")} open={sections.has("forces")} onToggle={() => flip("forces")}>
              <Slider name={t("Center force")} setting="centerForce" value={settings.centerForce} onChange={(centerForce) => set({ centerForce })} />
              <Slider name={t("Repel force")} setting="repelForce" value={settings.repelForce} onChange={(repelForce) => set({ repelForce })} />
              <Slider name={t("Link force")} setting="linkForce" value={settings.linkForce} onChange={(linkForce) => set({ linkForce })} />
            </Section>
          </div>
        </aside>
      )}
    </>
  );
}
