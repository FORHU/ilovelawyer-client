import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { KrSettings } from "../kr-settings";
import type { Section } from "../settings-content";

vi.mock("../settings-content", () => ({ SettingsContent: () => null }));
const viewport = vi.hoisted(() => ({ device: "desktop" }));
vi.mock("@/components/device/device-provider", () => ({ useDevice: () => viewport.device }));

vi.mock("@/lib/auth/session", () => ({
  useSession: (select: (state: object) => unknown) => select({
    user: { name: "Test Client", email: "client@example.test", username: "client" },
  }),
}));

function render(device: "mobile" | "desktop", slug: string | null = null) {
  viewport.device = device;
  return renderToStaticMarkup(createElement(KrSettings, { section: slug ? { slug, label: slug } as Section : undefined }));
}

describe("KR client settings", () => {
  it.each([null, "billing", "connected-accounts", "unknown"])("falls back safely from %s on either device", (slug) => {
    const desktop = render("desktop", slug);
    const mobile = render("mobile", slug);
    expect(desktop).toContain("client@example.test");
    expect(mobile).not.toContain("client@example.test");
    for (const html of [desktop, mobile]) {
      expect(html).toContain("/settings?section=ai-use");
      expect(html).toContain("/settings?section=account");
      expect(html).not.toContain("/settings?section=billing");
      expect(html).not.toContain("/settings?section=connected-accounts");
    }
  });

  it("opens both published legal routes from the mobile detail and includes a way back", () => {
    const html = render("mobile", "terms");
    for (const path of ["/settings", "/terms", "/privacy"]) expect(html).toContain(`href="${path}"`);
    expect(html).not.toContain("/settings?section=account");
  });
});
