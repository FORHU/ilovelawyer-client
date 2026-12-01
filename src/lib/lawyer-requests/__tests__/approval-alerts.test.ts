import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "@/lib/api/fetch";
import { approvalCaseHref, listApprovalAlerts, markApprovalRead } from "../approval-alerts";

vi.mock("@/lib/api/fetch", () => ({ apiFetch: vi.fn() }));
beforeEach(() => vi.clearAllMocks());

describe("Korean consultation approval alerts", () => {
  it("requests only approval notices, including when paginating and checking unread", async () => {
    await listApprovalAlerts("next page");
    await listApprovalAlerts(null, true);
    expect(apiFetch).toHaveBeenNthCalledWith(1, "/api/notifications?type=KR_CONSULTATION_APPROVED&limit=20&cursor=next+page");
    expect(apiFetch).toHaveBeenNthCalledWith(2, "/api/notifications?type=KR_CONSULTATION_APPROVED&limit=1&unreadOnly=true");
  });

  it("marks the selected notification as read", async () => {
    await markApprovalRead("notice-1");
    expect(apiFetch).toHaveBeenCalledWith("/api/notifications/notice-1/read", { method: "PUT" });
  });

  it("opens only the local client case consultation", () => {
    expect(approvalCaseHref("/cases/abc-123?tab=lawyer")).toBe("/cases/abc-123?tab=lawyer");
    for (const href of [null, "/dashboard", "//example.test/cases/c1?tab=lawyer", "/cases/../login?tab=lawyer"]) {
      expect(approvalCaseHref(href)).toBeNull();
    }
  });
});
