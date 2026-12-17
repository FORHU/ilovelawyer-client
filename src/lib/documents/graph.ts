"use client";

import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useSession } from "@/lib/auth/session";
import { ApiError, apiFetch } from "@/lib/api/fetch";
import { getAppSocket } from "@/lib/socket";
import type { MapItemInfo } from "@/lib/cases/case-map";

// The case's document graph (ilovelawyer-api's /api/client/cases/:id/documents/graph, which asks the
// graphify service). Documents are nodes; a link says why two documents belong together. The graph is
// graphology's serialised format, so the canvas imports it as is.

export type LinkKind = "DUPLICATE" | "VERSION_OF" | "SIMILAR_CONTENT" | "SHARES_ENTITY" | "REFERENCES" | "SAME_THREAD" | "SAME_EVENT";

export type EntityType =
  | "PERSON"
  | "ORGANIZATION"
  | "DATE"
  | "EVENT"
  | "AMOUNT"
  | "ADDRESS"
  | "ACCOUNT_OR_ID"
  | "DOCUMENT_REF"
  | "LAW_OR_CLAUSE";

/** One quote behind a link: where a shared name appears in one of the two documents. */
export interface LinkEvidence {
  documentId: string;
  page: number | null;
  quote: string;
  entity: string;
  role?: "SELF" | "CITED" | null;
}

export interface GraphNodeAttributes {
  name: string;
  mimeType: string | null;
  pageCount: number | null;
  uploadedAt: string;
  /** The day the document is about (YYYY-MM-DD), from the dates the case found in it; null when it has none. */
  documentDate?: string | null;
  degree: number;
  community: string | null;
  pageRank: number;
  entities: { id: string; type: EntityType; name: string }[];
  /** On the case map's graph: the item's kind and status (case-map.ts). Absent on a local graph. */
  item?: MapItemInfo;
}

export interface GraphEdgeAttributes {
  kind: LinkKind;
  weight: number;
  confidence: number;
  provenance: string;
  reason: string;
  evidence: LinkEvidence[] | null;
}

export interface GraphCommunity {
  id: string;
  label: string | null;
  size: number;
}

export interface DocumentGraph {
  options: { type: "undirected"; multi: boolean; allowSelfLoops: boolean };
  attributes: {
    caseId: string;
    documentCount: number;
    linkCount: number;
    centerId?: string;
    depth?: number;
    communities: GraphCommunity[];
    /** null until the case's first build has finished. */
    build: { version: number; finishedAt: string | null } | null;
  };
  nodes: { key: string; attributes: GraphNodeAttributes }[];
  edges: { key: string; source: string; target: string; undirected?: boolean; attributes: GraphEdgeAttributes }[];
}

export interface DocumentConnection {
  document: { id: string; name: string; mimeType: string | null; pageCount?: number | null; uploadedAt?: string };
  strength: number;
  links: { id: string; kind: LinkKind; reason: string; confidence: number; provenance: string; evidence: LinkEvidence[] | null }[];
}

export interface DocumentConnections {
  documentId: string;
  connections: DocumentConnection[];
}

export function getCaseGraph(caseId: string) {
  return apiFetch<DocumentGraph>(`/api/client/cases/${caseId}/documents/graph`);
}

export function getLocalGraph(caseId: string, documentId: string, depth: number) {
  return apiFetch<DocumentGraph>(`/api/client/cases/${caseId}/documents/${documentId}/local-graph?depth=${depth}`);
}

export function getConnections(caseId: string, documentId: string) {
  return apiFetch<DocumentConnections>(`/api/client/cases/${caseId}/documents/${documentId}/connections`);
}

export function setLinkHidden(caseId: string, linkId: string, hidden: boolean) {
  return apiFetch<unknown>(`/api/client/cases/${caseId}/document-links/${linkId}`, {
    method: "PATCH",
    body: JSON.stringify({ hidden }),
  });
}

/** Keyed by account, like caseKeys, and by case, so one event refreshes a case's every graph query. */
export const graphKeys = {
  all: (userId: string | undefined) => ["document-graph", userId ?? "signed-out"] as const,
  case: (userId: string | undefined, caseId: string) => [...graphKeys.all(userId), caseId] as const,
  graph: (userId: string | undefined, caseId: string) => [...graphKeys.case(userId, caseId), "graph"] as const,
  local: (userId: string | undefined, caseId: string, documentId: string, depth: number) =>
    [...graphKeys.case(userId, caseId), "local", documentId, depth] as const,
  connections: (userId: string | undefined, caseId: string, documentId: string) =>
    [...graphKeys.case(userId, caseId), "connections", documentId] as const,
};

/** The API answers 404 GRAPHIFY_DISABLED where the service is switched off: the feature then hides. */
export function isGraphDisabled(error: unknown): boolean {
  return error instanceof ApiError && error.code === "GRAPHIFY_DISABLED";
}

/** Neither a disabled service nor a missing document is worth asking again. */
function retryGraph(failures: number, error: unknown) {
  if (error instanceof ApiError && (error.status === 404 || error.status === 403)) return false;
  return failures < 2;
}

function useUserId() {
  return useSession((s) => s.user?.id);
}

/** `pollMs`: how often to ask again, given the graph so far; false to wait for the socket event.
 * Used while the graph is still being built, since that event can be missed. */
export function useCaseGraphQuery(caseId: string, enabled = true, pollMs: (graph: DocumentGraph | undefined) => number | false = () => false) {
  const userId = useUserId();
  return useQuery({
    queryKey: graphKeys.graph(userId, caseId),
    queryFn: () => getCaseGraph(caseId),
    enabled: !!userId && enabled,
    retry: retryGraph,
    staleTime: 30_000,
    refetchInterval: (query) => pollMs(query.state.data),
  });
}

export function useLocalGraphQuery(caseId: string, documentId: string, depth: number) {
  const userId = useUserId();
  return useQuery({
    queryKey: graphKeys.local(userId, caseId, documentId, depth),
    queryFn: () => getLocalGraph(caseId, documentId, depth),
    enabled: !!userId,
    retry: retryGraph,
    staleTime: 30_000,
  });
}

export function useConnectionsQuery(caseId: string, documentId: string | null) {
  const userId = useUserId();
  return useQuery({
    queryKey: graphKeys.connections(userId, caseId, documentId ?? ""),
    queryFn: () => getConnections(caseId, documentId!),
    enabled: !!userId && !!documentId,
    retry: retryGraph,
    staleTime: 30_000,
  });
}

/** "These aren't related": hides the link for good (graphify never brings it back), then refreshes. */
export function useHideLinkMutation(caseId: string) {
  const userId = useUserId();
  const cache = useQueryClient();
  return useMutation({
    mutationFn: (linkId: string) => setLinkHidden(caseId, linkId, true),
    onSuccess: () => cache.invalidateQueries({ queryKey: graphKeys.case(userId, caseId) }),
  });
}

/** Sent by the API when graphify has changed a case's links or groups. */
export const GRAPH_UPDATED_EVENT = "case:documents-graph-updated";

function invalidateAllGraphs(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: ["document-graph"] });
}

/** Mounted once in AppShell, after useAppSocket. Like the other socket hooks, the event is only a
 * prompt to refetch: a missed one just means the graph catches up on the next visit. */
export function useDocumentGraphSocket(): void {
  const queryClient = useQueryClient();
  const userId = useUserId();

  useEffect(() => {
    const sock = getAppSocket();
    const onUpdated = (payload: { caseId?: string } | undefined) => {
      if (payload?.caseId) void queryClient.invalidateQueries({ queryKey: graphKeys.case(userId, payload.caseId) });
      else invalidateAllGraphs(queryClient);
    };
    const onConnect = () => invalidateAllGraphs(queryClient);
    sock.on(GRAPH_UPDATED_EVENT, onUpdated);
    sock.on("connect", onConnect);
    return () => {
      sock.off(GRAPH_UPDATED_EVENT, onUpdated);
      sock.off("connect", onConnect);
    };
  }, [queryClient, userId]);
}

/** The names a link's quotes are about, each once, in order. */
export function evidenceNames(evidence: LinkEvidence[] | null | undefined): string[] {
  return [...new Set((evidence ?? []).map((e) => e.entity).filter(Boolean))];
}

/** Several links between the same two documents are drawn as one line: the strongest weight, every kind. */
export interface MergedEdge {
  source: string;
  target: string;
  weight: number;
  kinds: LinkKind[];
  linkIds: string[];
}

export function mergeEdges(edges: DocumentGraph["edges"]): MergedEdge[] {
  const byPair = new Map<string, MergedEdge>();
  for (const e of edges) {
    const [source, target] = e.source < e.target ? [e.source, e.target] : [e.target, e.source];
    const id = `${source}|${target}`;
    const merged = byPair.get(id) ?? { source, target, weight: 0, kinds: [], linkIds: [] };
    merged.weight = Math.max(merged.weight, e.attributes.weight);
    if (!merged.kinds.includes(e.attributes.kind)) merged.kinds.push(e.attributes.kind);
    merged.linkIds.push(e.key);
    byPair.set(id, merged);
  }
  return [...byPair.values()];
}
