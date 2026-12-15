"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";

// A graph setting kept in localStorage, which every graph on the page (and other tabs) follows at once.

const EVENT = "ilovelawyer:graph-stored-setting";
/** Values kept for this page only, where storage is blocked. */
const unsaved = new Map<string, string>();

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** The setting under `key`, read with `parse` (which must turn null into the defaults). */
export function useStoredSetting<T>(key: string, parse: (raw: string | null) => T): [T, (next: T) => void] {
  const read = useCallback(() => {
    try {
      return window.localStorage.getItem(key) ?? unsaved.get(key) ?? null;
    } catch {
      return unsaved.get(key) ?? null;
    }
  }, [key]);
  // The server has no storage: it, and the first render, use the defaults.
  const raw = useSyncExternalStore(subscribe, read, () => null);
  const value = useMemo(() => parse(raw), [parse, raw]);
  const update = useCallback(
    (next: T) => {
      const text = JSON.stringify(next);
      try {
        window.localStorage.setItem(key, text);
      } catch {
        unsaved.set(key, text);
      }
      window.dispatchEvent(new Event(EVENT));
    },
    [key],
  );
  return [value, update];
}
