import { apiFetch } from "@/lib/api/fetch";

export interface ReferenceFields { label: string; heldBy: string | null; note: string | null }
export interface EvidenceReference extends ReferenceFields {
  id: string;
  documentId: string | null;
  revision: number;
  state: "AWAITING_ORIGINAL" | "ATTACHED" | "UNAVAILABLE";
}
const path = (caseId: string) => `/api/client/cases/${encodeURIComponent(caseId)}/evidence/references`;
export const listReferences = (caseId: string) => apiFetch<EvidenceReference[]>(path(caseId));
export const addReference = (caseId: string, id: string, fields: ReferenceFields) =>
  apiFetch<EvidenceReference>(path(caseId), { method: "POST", body: JSON.stringify({ id, ...fields }) });
export const editReference = (caseId: string, row: EvidenceReference, changes: Partial<ReferenceFields> & { documentId?: string | null }) =>
  apiFetch<EvidenceReference>(`${path(caseId)}/${encodeURIComponent(row.id)}`, {
    method: "PATCH", body: JSON.stringify({ ...changes, revision: row.revision }),
  });

export function matchingReferences(rows: EvidenceReference[], query: string) {
  const needle = query.trim().toLowerCase();
  return rows.filter((row) => [row.label, row.heldBy, row.note].some((text) => text?.toLowerCase().includes(needle)));
}
