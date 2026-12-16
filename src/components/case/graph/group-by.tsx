"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Check, ChevronDown, ListFilter } from "lucide-react";
import { useT } from "@/components/site/language-provider";
import type { T } from "@/lib/i18n/translate";
import { currentLocale } from "@/lib/i18n/translate";
import { GROUP_MODES, MAIN_GROUP_MODES, MAP_GROUP_MODES, MORE_GROUP_MODES, type FileKind, type GroupMode, type GroupName } from "@/lib/documents/graph-groups";
import type { CaseMapSource, CaseMapStatus } from "@/lib/cases/case-map";
import { groupLabel } from "./labels";

// "Group by" over the case graph: the menu, the choice kept in this browser, and each group's name.

// v2: the design's modes, opening By date. A choice kept under v1 is left behind on purpose.
const STORAGE_KEY = "ilovelawyer.graph-group-by.v2";
const DEFAULT_MODE: GroupMode = "date";
const EVENT = "ilovelawyer:graph-group-by";
let unsaved: GroupMode | null = null;

function isMode(value: unknown): value is GroupMode {
  return typeof value === "string" && (GROUP_MODES as string[]).includes(value);
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function read(): GroupMode {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (isMode(stored)) return stored;
  } catch {
    // Storage blocked: the choice lasts for this page only.
  }
  return unsaved ?? DEFAULT_MODE;
}

/** The case graph's grouping, kept in this browser like the display settings. */
export function useGroupMode(): [GroupMode, (mode: GroupMode) => void] {
  const mode = useSyncExternalStore(subscribe, read, () => DEFAULT_MODE);
  const set = useCallback((next: GroupMode) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      unsaved = next;
    }
    window.dispatchEvent(new Event(EVENT));
  }, []);
  return [mode, set];
}

export function groupModeLabel(t: T, mode: GroupMode): string {
  switch (mode) {
    case "all":
      return t("All together");
    case "type":
      return t("By type");
    case "date":
      return t("By date");
    case "person":
      return t("By people");
    case "status":
      return t("By status");
    case "source":
      return t("By source");
    case "links":
      return t("Connections");
    case "topic":
      return t("Topic");
  }
}

function fileKindLabel(t: T, file: FileKind): string {
  switch (file) {
    case "pdf":
      return t("PDF");
    case "word":
      return t("Word document");
    case "sheet":
      return t("Spreadsheet");
    case "image":
      return t("Image");
    case "email":
      return t("Email");
    case "audio":
      return t("Audio");
    case "video":
      return t("Video");
    case "text":
      return t("Text");
    case "other":
      return t("File");
  }
}

export function statusLabel(t: T, status: CaseMapStatus): string {
  switch (status) {
    case "need":
      return t("Needs you");
    case "new":
      return t("New since your last visit");
    case "seen":
      return t("Seen by your lawyer");
    case "missing":
      return t("Missing");
    case "none":
      return t("Nothing to do");
  }
}

function sourceLabel(t: T, source: CaseMapSource): string {
  switch (source) {
    case "upload":
      return t("Your uploads");
    case "email":
      return t("From your email");
    case "intake":
      return t("From your intake chat");
    case "lawyer":
      return t("From your lawyer");
  }
}

function monthLabel(start: string): string {
  return new Date(`${start}T00:00:00.000Z`).toLocaleDateString(currentLocale(), { month: "long", year: "numeric", timeZone: "UTC" });
}

export function groupNameLabel(t: T, name: GroupName): string {
  switch (name.kind) {
    case "all":
      return t("Everything in your case");
    case "topic":
      return groupLabel(t, name.label, name.index);
    case "noTopic":
      return t("Not in a group");
    case "file":
      return fileKindLabel(t, name.file);
    case "month":
      return monthLabel(name.start);
    case "thisWeek":
      return t("This week");
    case "upcoming":
      return t("Coming up");
    case "status":
      return statusLabel(t, name.status);
    case "source":
      return sourceLabel(t, name.source);
    case "before":
      return t("Before {month}", { month: monthLabel(name.start) });
    case "person":
      return name.name;
    case "otherPeople":
      return t("Other people");
    case "noPerson":
      return t("No person named");
  }
}

/** A button showing the grouping, opening the list of groupings. */
/** `withMap`: the case map is drawn, so grouping by status and source is offered. */
export function GroupByMenu({ mode, onChange, withMap = false }: { mode: GroupMode; onChange: (mode: GroupMode) => void; withMap?: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  const item = (m: GroupMode) => (
    <button
      key={m}
      type="button"
      role="menuitemradio"
      aria-checked={m === mode}
      onClick={() => {
        onChange(m);
        setOpen(false);
        button.current?.focus();
      }}
      className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-xl px-3 text-left hover:bg-subtle ${m === mode ? "bg-subtle font-semibold" : ""}`}
    >
      {groupModeLabel(t, m)}
      {m === mode && <Check aria-hidden className="size-4 text-gold" />}
    </button>
  );

  return (
    <div ref={root} className="relative w-fit">
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${t("Group by")}: ${groupModeLabel(t, mode)}`}
        title={t("Group by")}
        onClick={() => setOpen((o) => !o)}
        className="flex h-11 items-center justify-between gap-2.5 rounded-full border border-line-input bg-surface pl-3.5 pr-3 text-sm font-semibold hover:border-gold sm:min-w-40"
      >
        <span className="flex items-center gap-2">
          <ListFilter aria-hidden className="size-4" />
          <span className="hidden sm:inline">{groupModeLabel(t, mode)}</span>
        </span>
        <ChevronDown aria-hidden className={`size-4 text-ink-2 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div role="menu" aria-label={t("Group by")} className="absolute left-0 top-full z-20 mt-2 min-w-56 rounded-2xl border border-line bg-surface p-1.5 text-sm shadow-lg">
          {MAIN_GROUP_MODES.filter((m) => withMap || !MAP_GROUP_MODES.includes(m)).map(item)}
          <p role="presentation" className="mt-1 border-t border-line px-3 pb-1 pt-2.5 text-xs font-semibold uppercase tracking-wide text-ink-2">
            {t("More")}
          </p>
          {MORE_GROUP_MODES.map(item)}
        </div>
      )}
    </div>
  );
}
