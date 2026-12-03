export const DOCUMENT_BATCH_SIZE = 30;

/** A link to a document reveals its whole batch, including when its data arrives after the link. */
export function documentWindowLimit(
  current: { viewKey: string; limit: number }, viewKey: string,
  documents: readonly { id: string }[], focusId?: string | null,
) {
  const index = focusId ? documents.findIndex((document) => document.id === focusId) : -1;
  const focusLimit = Math.ceil((index + 1) / DOCUMENT_BATCH_SIZE) * DOCUMENT_BATCH_SIZE;
  return Math.max(current.viewKey === viewKey ? current.limit : DOCUMENT_BATCH_SIZE, focusLimit);
}
