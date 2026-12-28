import { useMutation, useMutationState, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useSession } from "@/lib/auth/session";
import { ApiError } from "@/lib/api/fetch";
import { addMessageToCase, deleteCaseNow, pendingCases, restorePendingCase } from "./api";
import type { Case, CaseIntake } from "@/lib/types";
import {
  archiveCase,
  cancelMessage,
  createCase,
  deleteCase,
  deleteDocument,
  deleteMessage,
  getCase,
  getDocumentUrl,
  getIntake,
  listCases,
  listDocumentFolders,
  createDocumentFolder,
  moveDocuments,
  listMessages,
  refreshIntake,
  retryDocument,
  sendMessage,
  unarchiveCase,
  updateCase,
  uploadDocument,
  type CaseChanges,
  type NewCase,
} from "./api";

import { runTrackedUpload, uploadFilesInChunks, type UploadHooks, type UploadPlacement } from "@/lib/uploads/upload-loop";
import { folderOf, topLevelFolder } from "@/lib/uploads/collect-entries";
import { createFolderTree, folderKeys } from "@/lib/cases/folders";
import { useSentMessages } from "@/lib/cases/sent-messages";

// TanStack Query hooks for the client's cases. The request functions live in ./api.ts.

/** How often to check while a document is being read. */
const DOCUMENT_POLL_MS = 4000;
/** While a document couldn't be read: the API reads failed ones again every 5 minutes, and a
 * slower check shows one that came through, or that's being read again, without a reload (#192). */
const FAILED_DOCUMENT_POLL_MS = 60_000;
/** While the intake's job is running, how often to check for it to finish. */
const INTAKE_POLL_MS = 3000;

/** Keyed by account as well, so a session that ends without a sign-out (an expired refresh) never
 * shows the next account the previous one's cases. */
export const caseKeys = {
  all: (userId: string | undefined) => ["cases", userId ?? "signed-out"] as const,
  list: (userId: string | undefined) => [...caseKeys.all(userId), "list"] as const,
  archived: (userId: string | undefined) => [...caseKeys.all(userId), "archived"] as const,
  documentFolders: (userId: string | undefined, id: string) => [...caseKeys.all(userId), "folders", id] as const,
  detail: (userId: string | undefined, id: string) => [...caseKeys.all(userId), "detail", id] as const,
  messages: (userId: string | undefined, id: string) => [...caseKeys.all(userId), "messages", id] as const,
  intake: (userId: string | undefined, id: string) => [...caseKeys.all(userId), "intake", id] as const,
  evidence: (userId: string | undefined, id: string) => [...caseKeys.all(userId), "evidence", id] as const,
  evidenceStatus: (userId: string | undefined, id: string) => [...caseKeys.all(userId), "evidence-status", id] as const,
  /** The lawyer check; each answer adds its own entry beneath this one (see readiness.ts). */
  lawyerReadiness: (userId: string | undefined, id: string) => [...caseKeys.all(userId), "lawyer-readiness", id] as const,
};

/** The case's intake. A translation that has just finished can have given the title its other language too. */
export async function fetchIntake(queryClient: QueryClient, userId: string | undefined, caseId: string): Promise<CaseIntake> {
  const wasTranslating = queryClient.getQueryData<CaseIntake>(caseKeys.intake(userId, caseId))?.translation === "PENDING";
  const intake = await getIntake(caseId);
  if (wasTranslating && intake.translation !== "PENDING") {
    void queryClient.invalidateQueries({ queryKey: caseKeys.detail(userId, caseId) });
    void queryClient.invalidateQueries({ queryKey: caseKeys.list(userId) });
  }
  return intake;
}

/** The API is still writing the intake, or putting it in the app's language. */
export const isIntakeBusy = (intake: CaseIntake | undefined) => intake?.status === "RUNNING" || intake?.translation === "PENDING";

function useUserId() {
  return useSession((s) => s.user?.id);
}

export function useDocumentFolders(caseId: string) {
  const userId = useUserId();
  const cache = useQueryClient();
  const key = caseKeys.documentFolders(userId, caseId);
  const list = useQuery({ queryKey: key, queryFn: () => listDocumentFolders(caseId), enabled: !!userId });
  const create = useMutation({
    mutationFn: (name: string) => createDocumentFolder(caseId, name),
    onSuccess: ({ name }) => {
      cache.setQueryData<{ folders: string[] }>(key, (previous) => ({ folders: [...new Set([...(previous?.folders ?? []), name])] }));
      void cache.invalidateQueries({ queryKey: key });
    },
  });
  return { list, create };
}

export function useMoveDocuments(caseId: string) {
  const userId = useUserId();
  const cache = useQueryClient();
  return useMutation({
    mutationFn: (input: { documentIds: string[]; category: string | null }) => moveDocuments(caseId, input.documentIds, input.category),
    onSuccess: (result, input) => {
      const changed = new Set(input.documentIds);
      const detail = caseKeys.detail(userId, caseId);
      cache.setQueryData<Case>(detail, (previous) => previous && ({ ...previous, documents: previous.documents.map((doc) =>
        changed.has(doc.id) ? { ...doc, category: result.category } : doc) }));
      void cache.invalidateQueries({ queryKey: detail });
      void cache.invalidateQueries({ queryKey: caseKeys.documentFolders(userId, caseId) });
      void cache.invalidateQueries({ queryKey: caseKeys.list(userId) });
    },
  });
}

export function useCasesQuery() {
  const userId = useUserId();
  return useQuery({ queryKey: caseKeys.list(userId), queryFn: () => listCases(), enabled: !!userId });
}

export function useArchivedCasesQuery(enabled: boolean) {
  const userId = useUserId();
  return useQuery({ queryKey: caseKeys.archived(userId), queryFn: () => listCases(true), enabled: !!userId && enabled });
}

export function documentPollMs(c: Pick<Case, "documents"> | undefined): number | false {
  if (c?.documents.some((d) => d.status === "PENDING")) return DOCUMENT_POLL_MS;
  if (c?.documents.some((d) => d.status === "FAILED")) return FAILED_DOCUMENT_POLL_MS;
  return false;
}

export function useCaseQuery(id: string) {
  const userId = useUserId();
  return useQuery({
    queryKey: caseKeys.detail(userId, id),
    queryFn: () => getCase(id),
    enabled: !!userId,
    // Picks up a document once the API has read it.
    refetchInterval: (q) => documentPollMs(q.state.data),
  });
}

/** The Overview tab's content and status. Polls while the intake's own job is running, and while
 * the case has a document still being read — so the automatic triggers (after a chat reply, a
 * document finishing, or a case-details edit) show up without the client reloading the page. */
export function useIntakeQuery(caseId: string, hasPendingDocuments: boolean) {
  const userId = useUserId();
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: caseKeys.intake(userId, caseId),
    queryFn: () => fetchIntake(queryClient, userId, caseId),
    enabled: !!userId,
    refetchInterval: (q) => (isIntakeBusy(q.state.data) || hasPendingDocuments ? INTAKE_POLL_MS : false),
  });
}

/** The Update button. The response is always the current state — running right away if this
 * press started the job, or unchanged if one was already running. */
export function useRefreshIntakeMutation(caseId: string) {
  const queryClient = useQueryClient();
  const userId = useUserId();
  return useMutation({
    mutationFn: () => refreshIntake(caseId),
    onSuccess: (intake: CaseIntake) => {
      queryClient.setQueryData(caseKeys.intake(userId, caseId), intake);
    },
  });
}

/** Never polls, not even while the AI is answering: the reply's chat:done / chat:error over the
 * socket refetches it (lib/cases/chat-socket.ts). staleTime 0 so a reconnect or a tab coming back
 * into focus refetches it too. */
export function useMessagesQuery(caseId: string) {
  const userId = useUserId();
  return useQuery({
    queryKey: caseKeys.messages(userId, caseId),
    queryFn: () => listMessages(caseId),
    enabled: !!userId,
    staleTime: 0,
  });
}

export function useCreateCaseMutation() {
  const queryClient = useQueryClient();
  const userId = useUserId();
  return useMutation({
    mutationFn: (input: NewCase) => createCase(input),
    onSuccess: (created) => {
      queryClient.setQueryData(caseKeys.detail(userId, created.id), created);
      queryClient.invalidateQueries({ queryKey: caseKeys.list(userId) });
    },
  });
}

/** Whatever changed on a case can change what the lawyer check says, so that is asked again too. */
export function useUpdateCaseMutation(caseId: string) {
  const queryClient = useQueryClient();
  const userId = useUserId();
  return useMutation({
    mutationFn: (changes: CaseChanges) => updateCase(caseId, changes),
    onSuccess: (updated) => {
      queryClient.setQueryData(caseKeys.detail(userId, caseId), updated);
      queryClient.invalidateQueries({ queryKey: caseKeys.list(userId) });
      queryClient.invalidateQueries({ queryKey: caseKeys.lawyerReadiness(userId, caseId) });
      // Whether a lawyer can be asked rests on the case's details too (setting the part of the UK
      // ends REGION_UNKNOWN, #973). lawyerRequestKeys.eligibility, spelled out: that module imports this one.
      queryClient.invalidateQueries({ queryKey: [...caseKeys.all(userId), "lawyer-request", caseId, "eligibility"] });
    },
  });
}

/** Delete now couldn't erase the case's chats (503 CASE_ERASURE_UNAVAILABLE). UK and PH have then
 * scheduled it for deletion in 30 days instead; on KR nothing was deleted and it stays archived. */
export const isErasureUnavailable = (err: unknown) => err instanceof ApiError && err.code === "CASE_ERASURE_UNAVAILABLE";

/** Archive, restore and delete move a case between lists, so every case query is refreshed. */
function useCaseRemovalMutation<T>(fn: (id: string) => Promise<T>) {
  const queryClient = useQueryClient();
  const userId = useUserId();
  const refresh = (id: string) => {
    queryClient.removeQueries({ queryKey: caseKeys.detail(userId, id) });
    queryClient.removeQueries({ queryKey: caseKeys.messages(userId, id) });
    queryClient.invalidateQueries({ queryKey: caseKeys.list(userId) });
    queryClient.invalidateQueries({ queryKey: caseKeys.archived(userId) });
    queryClient.invalidateQueries({ queryKey: [...caseKeys.all(userId), "pending-deletion"] });
  };
  return useMutation({
    mutationFn: fn,
    onSuccess: (_result, id) => refresh(id),
    // A failed Delete now still scheduled the case: it has moved to Pending deletion.
    onError: (err, id) => {
      if (isErasureUnavailable(err)) refresh(id);
    },
  });
}

export const useArchiveCaseMutation = () => useCaseRemovalMutation(archiveCase);
export const useDeleteCaseMutation = () => useCaseRemovalMutation(deleteCase);
export const useDeleteCaseNow = () => useCaseRemovalMutation(deleteCaseNow);
export const useRestorePendingCase = () => useCaseRemovalMutation(restorePendingCase);

export function usePendingCases(enabled = true) {
  const userId = useUserId();
  return useQuery({ queryKey: [...caseKeys.all(userId), "pending-deletion"], queryFn: pendingCases, enabled: !!userId && enabled });
}
export const useUnarchiveCaseMutation = () => useCaseRemovalMutation(unarchiveCase);

/** What was sent is kept (sent-messages.ts) so the chat can show it: here rather than in the view, so it
 * holds when the client goes to another tab of the case meanwhile. */
export function useSendMessageMutation(caseId: string) {
  const queryClient = useQueryClient();
  const userId = useUserId();
  return useMutation({
    mutationFn: ({ text, documentIds }: { text: string; documentIds?: string[] }) => sendMessage(caseId, text, documentIds),
    onMutate: (message) => useSentMessages.getState().add(caseId, message),
    onSuccess: ({ messageId }, _message, key) => useSentMessages.getState().update(caseId, key, { messageId }),
    onError: (_err, _message, key) => {
      if (key) useSentMessages.getState().remove(caseId, key);
    },
    onSettled: async (_data, _err, _message, key) => {
      // The case too: sending a message updates it.
      await queryClient.invalidateQueries({ queryKey: caseKeys.all(userId) });
      if (key) useSentMessages.getState().update(caseId, key, { settled: true });
    },
  });
}

/** The Stop button. The case is refetched too. */
export function useCancelMessageMutation(caseId: string) {
  const queryClient = useQueryClient();
  const userId = useUserId();
  return useMutation({
    mutationFn: (messageId: string) => cancelMessage(caseId, messageId),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: caseKeys.messages(userId, caseId) });
      queryClient.invalidateQueries({ queryKey: caseKeys.detail(userId, caseId) });
      queryClient.invalidateQueries({ queryKey: caseKeys.list(userId) });
    },
  });
}

/** The Overview is read again with it, so everything of the case is asked again. */
export function useAddMessageMutation(caseId: string) {
  const queryClient = useQueryClient();
  const userId = useUserId();
  return useMutation({
    mutationFn: (messageId: string) => addMessageToCase(caseId, messageId),
    // Only the chat is waited for: the lawyer check among the rest can take a while.
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: caseKeys.all(userId) });
      return queryClient.invalidateQueries({ queryKey: caseKeys.messages(userId, caseId) }, { cancelRefetch: false });
    },
  });
}

/** Deleting costs and refunds nothing, but the Overview and the lawyer check are built from the
 * chat, so both are asked again. */
export function useDeleteMessageMutation(caseId: string) {
  const queryClient = useQueryClient();
  const userId = useUserId();
  return useMutation({
    mutationFn: (messageId: string) => deleteMessage(caseId, messageId),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: caseKeys.messages(userId, caseId) });
      queryClient.invalidateQueries({ queryKey: caseKeys.intake(userId, caseId) });
      queryClient.invalidateQueries({ queryKey: caseKeys.lawyerReadiness(userId, caseId) });
    },
  });
}

/** Every upload to the case still going, by its mutation key: the Documents tab lists their files
 * as rows while they upload (useMutationState). */
export function uploadDocumentsKey(userId: string | undefined, caseId: string) {
  return [...caseKeys.all(userId), "upload-documents", caseId] as const;
}

/** Plain files (the chat), or files with where they go: a folder, a category, or a placement per file
 * (a folder upload). The object form shows in the upload panel under `label`. */
type DocumentUpload =
  | File[]
  | { files: File[]; category?: string; folderId?: string | null; perFile?: (file: File) => UploadPlacement; label?: string; isFolder?: boolean };

function uploadFiles(input: DocumentUpload) {
  return Array.isArray(input) ? input : input.files;
}

/** The files of every upload to the case still going, from here or from the chat. */
export function useUploadingFiles(caseId: string): File[] {
  const userId = useUserId();
  return useMutationState({
    filters: { mutationKey: uploadDocumentsKey(userId, caseId), status: "pending" },
    select: (m) => uploadFiles((m.state.variables as DocumentUpload | undefined) ?? []),
  }).flat();
}

export function invalidateUploadedDocuments(queryClient: QueryClient, userId: string | undefined, caseId: string) {
  void queryClient.invalidateQueries({ queryKey: caseKeys.evidence(userId, caseId) });
  void queryClient.invalidateQueries({ queryKey: caseKeys.evidenceStatus(userId, caseId) });
  void queryClient.invalidateQueries({ queryKey: caseKeys.detail(userId, caseId) });
  void queryClient.invalidateQueries({ queryKey: caseKeys.list(userId) });
  void queryClient.invalidateQueries({ queryKey: caseKeys.documentFolders(userId, caseId) });
  void queryClient.invalidateQueries({ queryKey: folderKeys.all(userId, caseId) });
  void queryClient.invalidateQueries({ queryKey: caseKeys.intake(userId, caseId) });
}

/** Uploads any number of files, of any size, through the shared upload loop (50 a request, several
 * at once, large files in parts). Resolves with what went in and what didn't, rather than failing
 * the whole batch for one bad file. The object form shows in the upload panel, with Cancel and
 * Retry. */
export function useUploadDocumentsMutation(caseId: string) {
  const queryClient = useQueryClient();
  const userId = useUserId();
  return useMutation({
    mutationKey: uploadDocumentsKey(userId, caseId),
    mutationFn: async (input: DocumentUpload) => {
      const files = uploadFiles(input);
      const run = (toSend: File[], hooks: UploadHooks) => {
        const opts = Array.isArray(input) ? undefined : input;
        const perFile = opts?.perFile ?? (opts?.folderId || opts?.category ? () => ({ folderId: opts.folderId, category: opts.category }) : undefined);
        // Panel retries can finish after the original mutation has already settled.
        return uploadFilesInChunks({ caseId, files: toSend, perFile, ...hooks })
          .finally(() => invalidateUploadedDocuments(queryClient, userId, caseId));
      };
      return Array.isArray(input)
        ? run(files, {})
        : runTrackedUpload({ label: input.label ?? (files.length === 1 ? files[0]!.name : `${files.length}`), isFolder: input.isFolder, files, run });
    },
  });
}

/** #159: one file uploaded as the client's direct answer to a specific evidence gap (the "fill
 * this gap" action) — a single-file mutation, distinct from useUploadDocumentsMutation's batch,
 * since the gap it fills is part of what's being asked here, not a bulk drop. */
export function useUploadForGapMutation(caseId: string) {
  const queryClient = useQueryClient();
  const userId = useUserId();
  return useMutation({
    mutationFn: ({ file, missingEvidenceId }: { file: File; missingEvidenceId: string }) => uploadDocument(caseId, file, missingEvidenceId),
    onSettled: () => {
      invalidateUploadedDocuments(queryClient, userId, caseId);
      queryClient.invalidateQueries({ queryKey: [...caseKeys.all(userId), "missing-evidence", caseId] });
    },
  });
}

/** Removing a document changes the case, its row in the list, and the overview: its source
 * links go at once (SourceBadge looks the document up on the case), and the intake turns STALE. */
export function useDeleteDocumentMutation(caseId: string) {
  const queryClient = useQueryClient();
  const userId = useUserId();
  return useMutation({
    mutationFn: (documentId: string) => deleteDocument(caseId, documentId),
    onSettled: () => invalidateUploadedDocuments(queryClient, userId, caseId),
  });
}

/** The document goes back to PENDING, so useCaseQuery polls again until it's read. */
export function useRetryDocumentMutation(caseId: string) {
  const queryClient = useQueryClient();
  const userId = useUserId();
  return useMutation({
    mutationFn: (documentId: string) => retryDocument(caseId, documentId),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: caseKeys.detail(userId, caseId) });
      queryClient.invalidateQueries({ queryKey: caseKeys.intake(userId, caseId) });
    },
  });
}

/** Fetched on each View rather than cached: the link only lives a few minutes. */
export function useDocumentUrlMutation(caseId: string) {
  return useMutation({ mutationFn: (documentId: string) => getDocumentUrl(caseId, documentId) });
}

/** For uploading right after creating a case, before any component for it is mounted. Files picked
 * or dropped as a folder (folderOf) get that folder tree made first, with the uploaded names, and
 * go into it, skipping AI categorization; loose files go to the top level. Returns the files that
 * didn't go in, so the case can offer to retry them. */
export async function uploadAll(caseId: string, files: File[]) {
  const dirs = [...new Set(files.map(folderOf).filter(Boolean))];
  let folders: Record<string, string> = {};
  if (dirs.length) {
    try {
      ({ folders } = await createFolderTree(caseId, null, dirs));
    } catch {
      // Without the tree the files still go in, at the top level.
    }
  }
  const { failed } = await uploadFilesInChunks({
    caseId,
    files,
    perFile: (file) => {
      const dir = folderOf(file);
      return dir && folders[dir] ? { folderId: folders[dir], category: topLevelFolder(dir) } : {};
    },
  });
  return failed.map(({ file }) => file);
}

/** uploadAll for a component. Once done it drops the case as cached: useCreateCaseMutation seeded it
 * with no documents, and that copy would otherwise stay fresh (staleTime) and show an empty Documents
 * tab, and no folders, even though the files went in. */
export function useUploadAll() {
  const queryClient = useQueryClient();
  const userId = useUserId();
  return async (caseId: string, files: File[]) => {
    const failed = await uploadAll(caseId, files);
    if (failed.length < files.length) {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: caseKeys.detail(userId, caseId) }),
        queryClient.invalidateQueries({ queryKey: caseKeys.list(userId) }),
        queryClient.invalidateQueries({ queryKey: caseKeys.documentFolders(userId, caseId) }),
        queryClient.invalidateQueries({ queryKey: folderKeys.all(userId, caseId) }),
        queryClient.invalidateQueries({ queryKey: caseKeys.intake(userId, caseId) }),
      ]);
    }
    return failed;
  };
}
