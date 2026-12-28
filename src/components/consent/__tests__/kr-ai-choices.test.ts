import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { KrAiChoices } from "../kr-ai-choices";
import type { ConsentState } from "@/lib/consent/consents";

const fixture = vi.hoisted(() => ({ published: false, translated: true, pending: false, notice: "loaded" as "loaded" | "loading" | "failed", answer: undefined as ConsentState | undefined }));
vi.mock("@tanstack/react-query", () => ({ useIsMutating: () => 0, useQueryClient: () => ({ invalidateQueries: () => undefined }) }));
vi.mock("@/lib/consent/consents", () => ({
  useConsents: () => ({ data: fixture.answer && [fixture.answer], isPending: fixture.pending }),
}));
vi.mock("@/lib/consent/sensitive-info", () => ({ useSetSensitiveInfoMutation: () => ({}) }));
vi.mock("@/lib/consent/kr-ai", () => ({
  krAiNoticeKey: ["kr-ai-transfer-notice"],
}));
vi.mock("@/lib/consent/kr-ai-query", () => ({
  useKrAiTransferNotice: () => ({
    data: fixture.notice !== "loaded" ? undefined
      : fixture.published ? { version: "v2", ko: "Korean notice", en: fixture.translated ? "Verified provider details fixture" : "" } : null,
    isPending: fixture.notice === "loading",
    isError: fixture.notice === "failed",
    refetch: () => undefined,
  }),
}));

function transferField() {
  const html = renderToStaticMarkup(h(KrAiChoices, { source: "case_step" }));
  return html.split("<fieldset").find((field) => field.includes("Allow overseas processing for AI"))!;
}

function record(status: ConsentState["status"], outdated = false, version = "v2") {
  fixture.answer = { purpose: "OVERSEAS_TRANSFER_AI", status, outdated, version };
}

describe("KR overseas AI consent", () => {
  beforeEach(() => { fixture.published = false; fixture.translated = true; fixture.pending = false; fixture.notice = "loaded"; fixture.answer = undefined; });

  it.each([
    ["not_set", false, "No choice recorded"],
    ["withdrawn", false, "Declined or withdrawn"],
    ["granted", true, "Your previous agreement needs renewal"],
    ["granted", false, "Agreed"],
  ] as const)("shows the saved %s choice independently of publication (outdated %s)", (status, outdated, label) => {
    record(status, outdated);
    const html = transferField();
    expect(html).toContain(label);
    expect(html).toContain("while we prepare the overseas transfer notice");
    expect(html).not.toContain("Verified provider details fixture");
    const control = html.match(/<input[^>]*>/)![0];
    expect(control).toContain('type="checkbox"');
    expect(control.includes('checked=""')).toBe(status === "granted" && !outdated);
    expect(control.includes('disabled=""')).toBe(status !== "granted" || outdated);
  });

  it("distinguishes loading and unavailable records from a saved refusal", () => {
    fixture.pending = true;
    expect(transferField()).toContain("Loading your choice");
    fixture.pending = false;
    expect(transferField()).toContain("Choice unavailable");
  });

  it("keeps the English grant unavailable when only the Korean notice is published", () => {
    fixture.published = true;
    fixture.translated = false;
    record("not_set");
    const html = transferField();
    expect(html).toContain("Select Korean to read the published notice");
    expect(html.match(/<input[^>]*>/)![0]).toContain('disabled=""');
    record("granted");
    expect(transferField().match(/<input[^>]*>/)![0]).not.toContain('disabled=""');
  });

  it("shows renewal when a newer notice arrives before the consent query refreshes", () => {
    fixture.published = true;
    record("granted", false, "v1");
    const html = transferField();
    expect(html).toContain("Your previous agreement needs renewal");
    expect(html.match(/<input[^>]*>/)![0]).not.toContain('checked=""');
    expect(html).toContain("Withdraw previous agreement");
  });

  it("places the configured disclosure and withdrawal guidance above published choices", () => {
    fixture.published = true;
    record("not_set");
    const html = transferField();
    expect(html).toContain("documents you previously uploaded");
    expect(html.indexOf("Verified provider details fixture")).toBeLessThan(html.indexOf("I agree"));
    expect(html).toContain("withdraw your consent at any time in Settings");
    expect(html.match(/<input[^>]*>/)![0]).not.toContain('disabled=""');
  });

  it("says the box stays locked and points to the manual form while the notice is unpublished", () => {
    record("not_set");
    const html = transferField();
    expect(html).toContain("this box stays locked");
    expect(html).toContain("manual form");
    expect(html).not.toContain("Try again");
  });

  it("tells a failed notice load apart from an unpublished notice and offers a retry", () => {
    fixture.notice = "failed";
    record("not_set");
    const html = transferField();
    expect(html).toContain("couldn’t load the overseas transfer notice");
    expect(html).not.toContain("while we prepare the overseas transfer notice");
    expect(html).toContain("Try again");
    expect(html.match(/<input[^>]*>/)![0]).toContain('disabled=""');
  });

  it("says the notice is loading instead of unpublished while it loads", () => {
    fixture.notice = "loading";
    record("not_set");
    const html = transferField();
    expect(html).toContain("Loading the overseas transfer notice");
    expect(html).not.toContain("this box stays locked");
  });
});
