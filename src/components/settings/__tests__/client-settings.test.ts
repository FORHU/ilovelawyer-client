import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { DeviceProvider } from "@/components/device/device-provider";
import { LanguageProvider } from "@/components/site/language-provider";
import { SiteProvider } from "@/components/site/site-provider";
import type { TenantCode } from "@/lib/tenant/client-tenant";
import { ClientSettings } from "../client-settings";

vi.mock("@/lib/auth/session", () => ({
  useSession: (select: (state: object) => unknown) => select({
    user: { id: "qa", name: "Test Client", email: "client@example.test", username: "client" },
  }),
}));
vi.mock("@/lib/auth/mutations", () => ({ useLogoutMutation: () => ({ isPending: false }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));

function render(site: TenantCode, device: "desktop" | "mobile", section: string | null = null) {
  return renderToStaticMarkup(h(SiteProvider, { initial: site, children:
    h(LanguageProvider, { initial: "en", children:
      h(DeviceProvider, { initial: device, children:
        h(QueryClientProvider, { client: new QueryClient() }, h(ClientSettings, { section })),
      }),
    }),
  }));
}

const complaint = { PH: "Complaint or privacy request", UK: "Make a data protection complaint" };

describe.each(["PH", "UK", "KR"] as const)("%s client settings", (site) => {
  it("shows its working sections on desktop and mobile", () => {
    for (const device of ["desktop", "mobile"] as const) {
      const menu = render(site, device);
      for (const slug of ["profile", "appearance", "ai-use", "account", "terms"]) expect(menu).toContain(`href="/settings?section=${slug}"`);
      expect(menu.includes("section=connected-accounts")).toBe(site !== "KR");
      expect(menu.includes("section=language")).toBe(site === "KR");
      expect(menu).not.toContain("section=billing");
      if (site !== "KR") expect(menu).toContain(complaint[site]);
    }
  });

  it("falls back to profile or the mobile index on stale links", () => {
    for (const slug of [null, "billing", "unknown", site === "KR" ? "connected-accounts" : "language"]) {
      expect(render(site, "desktop", slug)).toContain("client@example.test");
      const mobile = render(site, "mobile", slug);
      expect(mobile).not.toContain("client@example.test");
      expect(mobile).toContain("section=profile");
    }
  });

  it("opens local Terms and Privacy from the mobile detail", () => {
    const html = render(site, "mobile", site === "KR" ? "terms" : "legal");
    for (const path of ["/settings", "/terms", "/privacy"]) expect(html).toContain(`href="${path}"`);
    expect(html).not.toContain("section=profile");
  });

  it("lets the client edit their name but not their email", () => {
    const html = render(site, "mobile", "profile");
    expect(html).toContain('aria-label="Edit name"');
    expect(html).toContain("Test Client");
    expect(html).not.toContain("<input");
  });

  it("shows its rows without the default link underline", () => {
    const rows = [...render(site, "mobile").matchAll(/<a [^>]*section=[^>]*>/g)];
    expect(rows.length).toBeGreaterThan(0);
    for (const [row] of rows) expect(row).toContain("no-underline");
  });

  it("offers the site's account closure action", () => {
    const html = render(site, "mobile", "account");
    // PH and KR (#1087) clients close their own account; UK ones contact support.
    expect(html).toContain(site === "UK" ? "Contact support" : "Close account…");
    expect(html).toContain("Sign out");
  });
});

it.each(["PH", "UK"] as const)("keeps the %s support link pointed at its complaint form", (site) => {
  const html = render(site, "mobile", "terms");
  expect(html).toContain(complaint[site]);
  expect(html).toContain("Describe your privacy concern or request");
  expect(html.includes("within 30 days")).toBe(site === "UK");
});
