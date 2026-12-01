import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import Landing from "@/app/(landing)/page";
import Terms from "@/app/(landing)/terms/page";
import Privacy from "@/app/(landing)/privacy/page";
import Refunds from "@/app/(landing)/refunds/page";
import { DeviceProvider } from "@/components/device/device-provider";
import { LanguageProvider } from "@/components/site/language-provider";
import { SiteProvider } from "@/components/site/site-provider";
import { headers } from "next/headers";

vi.mock("next/headers", () => ({ headers: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/",
}));

const routes = { landing: Landing, terms: Terms, privacy: Privacy, refunds: Refunds };

describe.each(["ko", "en"] as const)("Korean legal routes in %s", (lang) => {
  it.each(Object.entries(routes))("renders %s without placeholders", async (name, route) => {
    vi.mocked(headers).mockResolvedValue(new Headers({ host: "kr-client.ilovelawyer.com", cookie: `lang=${lang}` }));
    const page = await route();
    for (const device of ["desktop", "mobile"] as const) {
      const html = renderToStaticMarkup(h(SiteProvider, { initial: "KR", children:
        h(LanguageProvider, { initial: lang, children: h(DeviceProvider, { initial: device, children: page }) }),
      }));
      const text = html.replace(/<[^>]+>/g, " ");
      expect(html).toMatch(/<main\b/);
      expect(html).toMatch(/<h1\b/);
      expect(text).not.toMatch(/\[[^\]]*\]/);
      if (name === "privacy") {
        expect(text).not.toMatch(/\bICO\b|\bIDTA\b|\bsolicitors?\b/i);
        expect(text).toContain(lang === "ko" ? "최종 방침 준비 중" : "Final notice in preparation");
        expect(text).toContain(lang === "ko" ? "개인정보분쟁조정위원회" : "Personal Information Dispute Mediation Committee");
        expect(text).toContain("Amazon S3");
        expect(text).toContain("OpenAI");
      }
    }
  });
});
