import type { DocumentGraph } from "./graph";

// Where a case's graph is, worked out from the case's documents (read by the API) and the graph
// (built by graphify): reading the files, then connecting them, then grouping them, then done.

export type GraphStage = "empty" | "reading" | "connecting" | "grouping" | "done";

export interface GraphProgress {
  stage: GraphStage;
  /** Documents uploaded to the case, the unreadable ones included. */
  total: number;
  /** Read by the API. */
  read: number;
  /** Still being read. */
  reading: number;
  /** Couldn't be read: they never join the graph. */
  failed: number;
  /** Read documents graphify has taken in. */
  connected: number;
  /** 0..1 across all three steps, for a progress bar. */
  fraction: number;
}

/** After this long with nothing new uploaded, a read document that isn't in the graph is taken as one
 * graphify leaves out (an audio file, a graph that is switched off), not one still on its way. */
export const GRAPH_WAIT_LIMIT_MS = 10 * 60_000;

/** How often to ask for the graph again while it is still being built. */
export const GRAPH_PROGRESS_POLL_MS = 4_000;

export function graphProgress(
  documents: readonly { status: string; uploadedAt: string }[],
  graph: Pick<DocumentGraph, "attributes" | "nodes"> | undefined,
  now: number = Date.now(),
): GraphProgress {
  const total = documents.length;
  const read = documents.filter((d) => d.status === "READY").length;
  const reading = documents.filter((d) => d.status === "PENDING").length;
  const failed = total - read - reading;
  const connected = Math.min(read, graph ? graph.nodes.length : 0);
  const latest = documents.reduce((max, d) => Math.max(max, Date.parse(d.uploadedAt) || 0), 0);
  const waitedTooLong = now - latest > GRAPH_WAIT_LIMIT_MS;

  let stage: GraphStage;
  if (total === 0) stage = "empty";
  else if (reading > 0) stage = "reading";
  else if (connected < read && !waitedTooLong) stage = "connecting";
  else if (connected > 0 && graph?.attributes.build == null && !waitedTooLong) stage = "grouping";
  else stage = "done";

  const readable = total - failed;
  const steps = readable * 2 + 1;
  const doneSteps = read + connected + (stage === "done" ? 1 : 0);
  const fraction = stage === "done" || readable === 0 ? 1 : Math.min(1, doneSteps / steps);
  return { stage, total, read, reading, failed, connected, fraction };
}

export function isGraphBuilding(stage: GraphStage): boolean {
  return stage === "reading" || stage === "connecting" || stage === "grouping";
}
