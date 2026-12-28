import type { DocumentGraph } from "./graph";

type ContextSource = { getContext(id: string): unknown };

const makeCanvas = (): ContextSource => document.createElement("canvas");

/**
 * Whether this browser can draw the graph with WebGL. Tries webgl2 first,
 * then webgl. Any error (blocked GPU, privacy setting) counts as no.
 */
export function canUseWebGL(make: () => ContextSource = makeCanvas): boolean {
  try {
    const canvas = make();
    return Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

/**
 * Calls onLost when the WebGL context of a canvas under `target` is lost and the browser doesn't
 * restore it within graceMs. Sigma redraws by itself after a restore (a GPU reset, too many tabs),
 * so only a loss that lasts means the map can't be drawn. The events don't bubble, so this listens
 * in the capture phase. Returns a function that stops watching.
 */
export function watchContextLoss(target: EventTarget, onLost: () => void, graceMs = 3000): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const clear = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };
  const lost = () => {
    clear();
    timer = setTimeout(() => {
      timer = null;
      onLost();
    }, graceMs);
  };
  const watching = new AbortController();
  const options = { capture: true, signal: watching.signal };
  target.addEventListener("webglcontextlost", lost, options);
  target.addEventListener("webglcontextrestored", clear, options);
  return () => {
    watching.abort();
    clear();
  };
}

export interface FallbackSection {
  key: string;
  /** The group's name; null when the documents aren't grouped. */
  label: string | null;
  ids: string[];
}

/**
 * The documents for the list shown in place of the map: in the groups' order when grouped,
 * else as one list. Within a section the most important come first, then by name.
 */
export function fallbackSections(
  graph: DocumentGraph,
  groups?: readonly { key: string; label: string; documentIds: readonly string[] }[] | null,
): FallbackSection[] {
  const attributes = new Map(graph.nodes.map((n) => [n.key, n.attributes]));
  const ranked = (ids: readonly string[]) =>
    ids
      .filter((id) => attributes.has(id))
      .sort((a, b) => {
        const x = attributes.get(a)!;
        const y = attributes.get(b)!;
        return y.pageRank - x.pageRank || x.name.localeCompare(y.name);
      });
  if (!groups) return [{ key: "all", label: null, ids: ranked(graph.nodes.map((n) => n.key)) }];
  return groups.map((g) => ({ key: g.key, label: g.label, ids: ranked(g.documentIds) })).filter((s) => s.ids.length > 0);
}
