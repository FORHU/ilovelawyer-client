import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/site/language-provider";
import { SiteProvider } from "@/components/site/site-provider";
import type { ClientLawyerProfile } from "@/lib/lawyers/marketplace";
import type { TenantCode } from "@/lib/tenant/client-tenant";
import { requestCaseId } from "../case-route";
import { LawyerProfileMobile } from "../lawyer-profile.mobile";

const state = vi.hoisted(() => ({ cases: [] as { id: string; title: string }[], linked: null as string | null }));
vi.mock("@/lib/cases/queries", () => ({ useCasesQuery: () => ({ data: state.cases, isPending: false, refetch: vi.fn() }) }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/lawyers/l1",
  useSearchParams: () => new URLSearchParams(state.linked ? { caseId: state.linked } : {}),
}));

const cases = [{ id: "a", title: "Wage claim" }, { id: "b", title: "Deposit" }];

describe("requestCaseId", () => {
  const base = { requested: null, chosen: null, picked: null, cases };
  it("keeps a linked case over everything else, even one that isn't listed", () => {
    expect(requestCaseId({ ...base, requested: "gone", chosen: "a", picked: "b" })).toBe("gone");
  });
  it("uses the case chosen here, then the directory's, then the first", () => {
    expect(requestCaseId({ ...base, chosen: "a", picked: "b" })).toBe("a");
    expect(requestCaseId({ ...base, picked: "b" })).toBe("b");
    expect(requestCaseId(base)).toBe("a");
  });
  it("ignores a directory pick that is no longer a case, and is null with no cases", () => {
    expect(requestCaseId({ ...base, picked: "gone" })).toBe("a");
    expect(requestCaseId({ ...base, picked: "gone", cases: [] })).toBeNull();
  });
});

const lawyer: ClientLawyerProfile = {
  id: "l1", name: "김민수", avatarUrl: null, firmName: null, town: null, regulator: null, registrationNumber: null,
  practiceAreas: [], caseAreas: [], qualifiedJurisdictions: [], languages: [], bio: "", firstConsultationFee: null,
  verifiedAt: null, rating: null, reviewCount: 0, available: true, ratingBreakdown: [0, 0, 0, 0, 0], reviews: [],
};

function render(site: TenantCode, lang: "ko" | "en") {
  return renderToStaticMarkup(h(SiteProvider, { initial: site, children:
    h(LanguageProvider, { initial: lang, children:
      h(QueryClientProvider, { client: new QueryClient() }, h(LawyerProfileMobile, { lawyer })),
    }),
  }));
}

describe("the phone profile's footer", () => {
  beforeEach(() => {
    state.cases = cases;
    state.linked = null;
  });

  it("names the case and offers to change it on KR, with the back link in Korean", () => {
    const html = render("KR", "ko");
    expect(html).toContain("사건: Wage claim");
    expect(html).toContain('aria-label="사건 변경"');
    expect(html).toContain("모든 변호사");
    expect(html).not.toContain("All lawyers");
  });

  it("names a linked case without offering to change it", () => {
    state.linked = "b";
    const html = render("KR", "ko");
    expect(html).toContain("사건: Deposit");
    expect(html).not.toContain("사건 변경");
  });

  it("has no case line without a case, or on the UK site", () => {
    expect(render("UK", "en")).not.toContain("Case: ");
    state.cases = [];
    expect(render("KR", "ko")).not.toContain("사건: ");
  });
});
