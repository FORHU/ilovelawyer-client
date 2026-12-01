import { apiFetch } from "@/lib/api/fetch";

export const approvalAlertType = "KR_CONSULTATION_APPROVED";

export interface ApprovalAlert {
  id: string;
  title: string;
  message: string;
  link: string | null;
  isRead: boolean;
  createdAt: string;
}

interface AlertPage {
  notifications: ApprovalAlert[];
  nextCursor: string | null;
}

export function listApprovalAlerts(cursor: string | null = null, unreadOnly = false) {
  const params = new URLSearchParams({ type: approvalAlertType, limit: unreadOnly ? "1" : "20" });
  if (cursor) params.set("cursor", cursor);
  if (unreadOnly) params.set("unreadOnly", "true");
  return apiFetch<AlertPage>(`/api/notifications?${params}`);
}

export function markApprovalRead(id: string) {
  return apiFetch<void>(`/api/notifications/${encodeURIComponent(id)}/read`, { method: "PUT" });
}

/** The notice refers to the client's original case. Only navigate to that local surface. */
export function approvalCaseHref(link: string | null): string | null {
  return link && /^\/cases\/[A-Za-z0-9_-]+\?tab=lawyer$/.test(link) ? link : null;
}
