import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api/fetch";
import { useSession } from "@/lib/auth/session";
import { caseKeys } from "@/lib/cases/queries";

/** A folder of the case's documents (ilovelawyer-api Folder, shared with the lawyer app): nested,
 * duplicate names allowed. `origin` AI marks the folder the AI files a category into. */
export interface CaseFolder {
  id: string;
  name: string;
  origin: "AI" | "USER" | "UPLOAD";
  parentId: string | null;
  status: "ACTIVE" | "ARCHIVED";
  /** Documents in it and every folder under it. */
  documentCount: number;
  totalBytes: number;
}

const base = (caseId: string) => `/api/client/cases/${encodeURIComponent(caseId)}`;

function post<T>(path: string, body: unknown, method = "POST") {
  return apiFetch<T>(path, { method, body: JSON.stringify(body) });
}

export const folderKeys = {
  all: (userId: string | undefined, caseId: string) => [...caseKeys.all(userId), "folder-tree", caseId] as const,
  level: (userId: string | undefined, caseId: string, parentId: string | null) => [...folderKeys.all(userId, caseId), "level", parentId ?? "root"] as const,
  archived: (userId: string | undefined, caseId: string) => [...folderKeys.all(userId, caseId), "archived"] as const,
  path: (userId: string | undefined, caseId: string, folderId: string) => [...folderKeys.all(userId, caseId), "path", folderId] as const,
};

function useUserId() {
  return useSession((s) => s.user?.id);
}

/** One level of folders (null = the top level), each with its subtree's file count and size. */
export function useFolders(caseId: string, parentId: string | null, enabled = true) {
  const userId = useUserId();
  return useQuery({
    queryKey: folderKeys.level(userId, caseId, parentId),
    queryFn: () => apiFetch<CaseFolder[]>(`${base(caseId)}/folders?parentId=${encodeURIComponent(parentId ?? "root")}`),
    enabled: !!userId && enabled,
  });
}

/** Archived folders whose parent isn't archived. */
export function useArchivedFolders(caseId: string, enabled = true) {
  const userId = useUserId();
  return useQuery({
    queryKey: folderKeys.archived(userId, caseId),
    queryFn: () => apiFetch<Array<CaseFolder & { folderIds: string[] }>>(`${base(caseId)}/folders/archived`),
    enabled: !!userId && enabled,
  });
}

/** The folder and its ancestors, top level first: the breadcrumb. */
export function useFolderPath(caseId: string, folderId: string | null) {
  const userId = useUserId();
  return useQuery({
    queryKey: folderKeys.path(userId, caseId, folderId ?? ""),
    queryFn: () => apiFetch<{ id: string; name: string; parentId: string | null }[]>(`${base(caseId)}/folders/${folderId}/path`),
    enabled: !!userId && !!folderId,
  });
}

/** A folder upload's tree, under `parentId`: every folder new, with the uploaded names. Returns
 * each path's folder id, keyed by the paths as sent. */
export function createFolderTree(caseId: string, parentId: string | null, paths: string[]) {
  return post<{ folders: Record<string, string> }>(`${base(caseId)}/folders/tree`, { parentId, paths });
}

/** Folder changes move documents' places and counts, so the folders and the case are refetched. */
function useFolderMutation<V>(caseId: string, fn: (v: V) => Promise<unknown>) {
  const userId = useUserId();
  const cache = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSettled: () => {
      void cache.invalidateQueries({ queryKey: folderKeys.all(userId, caseId) });
      void cache.invalidateQueries({ queryKey: caseKeys.detail(userId, caseId) });
      void cache.invalidateQueries({ queryKey: caseKeys.documentFolders(userId, caseId) });
    },
  });
}

export const useCreateFolder = (caseId: string) =>
  useFolderMutation(caseId, ({ name, parentId }: { name: string; parentId: string | null }) => post<CaseFolder>(`${base(caseId)}/folders`, { name, parentId }));

export const useRenameFolder = (caseId: string) =>
  useFolderMutation(caseId, ({ folderId, name }: { folderId: string; name: string }) => post<CaseFolder>(`${base(caseId)}/folders/${folderId}`, { name }, "PATCH"));

export const useMoveFolder = (caseId: string) =>
  useFolderMutation(caseId, ({ folderId, parentId }: { folderId: string; parentId: string | null }) =>
    post<CaseFolder>(`${base(caseId)}/folders/${folderId}`, { parentId }, "PATCH"));

export const useArchiveFolder = (caseId: string) =>
  useFolderMutation(caseId, (folderId: string) => post<{ failed: unknown[] }>(`${base(caseId)}/folders/${folderId}/archive`, {}));

export const useRestoreFolder = (caseId: string) =>
  useFolderMutation(caseId, (folderId: string) => post<{ failed: unknown[] }>(`${base(caseId)}/folders/${folderId}/unarchive`, {}));

/** Only an archived folder can be deleted (the API answers 409 otherwise), like a document. */
export const useDeleteFolder = (caseId: string) =>
  useFolderMutation(caseId, (folderId: string) => apiFetch(`${base(caseId)}/folders/${folderId}`, { method: "DELETE" }));

/** Moves documents into a folder (null = the top level), 50 a request. */
export const useMoveToFolder = (caseId: string) =>
  useFolderMutation(caseId, async ({ ids, folderId }: { ids: string[]; folderId: string | null }) => {
    const failed: { id: string; error: string }[] = [];
    for (let i = 0; i < ids.length; i += 50) {
      const r = await post<{ succeeded: string[]; failed: { id: string; error: string }[] }>(`${base(caseId)}/documents/move`, { ids: ids.slice(i, i + 50), folderId });
      failed.push(...r.failed);
    }
    if (failed.length) throw new Error(failed[0]!.error);
    return { moved: ids.length };
  });
