import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/site/language-provider";
import { SiteProvider } from "@/components/site/site-provider";
import { DeleteAccountFlow } from "@/components/support/delete-account-flow";

const screen = vi.hoisted(() => ({ step: "WARN" }));
// Server-render each confirmation reached after the account check without submitting real requests.
vi.mock("react", async (importOriginal) => {
  const react = await importOriginal<typeof import("react")>();
  return { ...react, useState: (initial: unknown) => react.useState(initial === "WARN" ? screen.step : initial) };
});
vi.mock("@/lib/support/queries", () => ({ useDeletionCheckQuery: () => ({ data: {} }) }));
vi.mock("@/lib/auth/mutations", () => ({ useDeleteAccountMutation: () => ({ isPending: false }) }));

function render(tenant: "PH" | "UK" | "KR") {
  return renderToStaticMarkup(h(SiteProvider, { initial: tenant, children:
    h(LanguageProvider, { initial: "en", children: h(DeleteAccountFlow, { onDone: vi.fn() }) }),
  }));
}

describe("account closure confirmation", () => {
  it.each(["WARN", "PASSWORD", "CONFIRM"])("describes the PH request at %s", (step) => {
    screen.step = step;
    const html = render("PH");
    expect(html).toContain("scheduled for deletion after 30 days");
    expect(html).toContain("Signing in before then cancels the request");
    expect(html).toContain("Financial records may be retained separately");
    expect(html).not.toMatch(/will be deleted|chat credits|lawyer request/i);
    if (step !== "WARN") expect(html).toContain("Schedule account closure</button>");
    if (step === "PASSWORD") expect(html).toContain('type="password"');
  });

  it.each(["UK", "KR"] as const)("keeps self-service closure unavailable for %s", (tenant) => {
    const html = render(tenant);
    expect(html).toContain("Self-service account closure is currently unavailable");
    expect(html).not.toContain("<form");
  });
});
