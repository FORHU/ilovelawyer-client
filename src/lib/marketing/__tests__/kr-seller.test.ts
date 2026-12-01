import { describe, expect, it } from "vitest";
import { sellerRegistrationLine } from "../kr-seller";

describe("Korean seller registration", () => {
  it("withholds both numbers until the verified pair is complete", () => {
    expect(sellerRegistrationLine("ko", null)).toBe("");
    expect(sellerRegistrationLine("ko", { businessNumber: "invalid", mailOrderNumber: "test-only" })).toBe("");
    expect(sellerRegistrationLine("en", { businessNumber: "123-45-67890", mailOrderNumber: " " })).toBe("");
  });
  it("renders a complete pair with labels in the visitor's language", () => {
    const fixture = { businessNumber: "123-45-67890", mailOrderNumber: "test-only" };
    expect(sellerRegistrationLine("ko", fixture)).toContain("사업자등록번호: 123-45-67890 · 통신판매업 신고번호: test-only");
    expect(sellerRegistrationLine("en", fixture)).toContain("Korean business registration: 123-45-67890. Mail-order registration: test-only.");
  });
});
