import { describe, it, expect } from "vitest";
import { CLIENT_REQUEST_STATUSES } from "@/lib/client-handoff";
import { lawyerTabStatus, requestStatusText } from "../tab-status";

describe("lawyerTabStatus", () => {
  it("has a pill for every status", () => {
    for (const s of CLIENT_REQUEST_STATUSES) expect(lawyerTabStatus(s).text).not.toBe("");
  });

  it("flags a quote to review and an unfound lawyer as alerts", () => {
    expect(lawyerTabStatus("QUOTED").tone).toBe("error");
    expect(lawyerTabStatus("EXPIRED").tone).toBe("error");
  });

  it("keeps direct Korean requests distinct from existing requests on the same site", () => {
    expect(requestStatusText({ status: "ROUTED", workflow: "DIRECT" })).toBe("Request sent");
    expect(lawyerTabStatus("ENGAGED", "Anne", "DIRECT").text).toBe("Consultation request approved");
    expect(requestStatusText({ status: "ROUTED", workflow: "KR_DIRECT" })).toBe("Request sent");
    expect(lawyerTabStatus("ENGAGED", "Kim", "KR_DIRECT").text).toBe("Consultation request approved");
    expect(lawyerTabStatus("ROUTED", null, "LEGACY").text).toBe("Finding a lawyer");
    expect(lawyerTabStatus("ROUTED", null).text).toBe("Finding a lawyer");
  });

  it("names the lawyer once engaged, when known", () => {
    expect(lawyerTabStatus("ENGAGED", "Priya")).toEqual({ text: "Working with Priya", tone: "success" });
    expect(lawyerTabStatus("ENGAGED").text).toBe("Working with your lawyer");
  });
});
