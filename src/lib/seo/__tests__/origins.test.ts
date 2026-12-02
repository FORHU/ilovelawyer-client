import { describe, it, expect } from "vitest";
import { TENANT_CODES } from "@/lib/tenant/client-tenant";
import { resolveClientSite } from "@/lib/tenant/resolve-host";
import { CANONICAL_ORIGINS, canonicalUrl, isCanonicalHost, isProductionHost, normalizeHost } from "../origins";

describe("normalizeHost", () => {
  it("lower-cases and drops the port", () => {
    expect(normalizeHost("UK-Client.ilovelawyer.com:443")).toBe("uk-client.ilovelawyer.com");
    expect(normalizeHost(null)).toBe("");
  });
});

describe("production hosts", () => {
  it.each(["uk-client.ilovelawyer.com", "kr-client.ilovelawyer.com", "ph-client.ilovelawyer.com", "ilovelawyer.com", "www.ilovelawyer.com", "KR-CLIENT.ilovelawyer.com:443"])(
    "%s is production",
    (host) => expect(isProductionHost(host)).toBe(true),
  );

  it.each([
    "uk-client-dev.ilovelawyer.com",
    "app-dev.ilovelawyer.com",
    "app.ilovelawyer.com",
    "uk-client-local.ilovelawyer.com",
    "kr-client.ilovelawyer.localhost:3004",
    "localhost:3004",
    "uk.ilovelawyer.com",
    "evil.com",
    "",
    null,
  ])("%s is not", (host) => expect(isProductionHost(host)).toBe(false));

  it("only the per-site hosts are canonical, not the apex", () => {
    expect(isCanonicalHost("uk-client.ilovelawyer.com")).toBe(true);
    expect(isCanonicalHost("ilovelawyer.com")).toBe(false);
    expect(isCanonicalHost("uk-client-dev.ilovelawyer.com")).toBe(false);
  });
});

describe("canonical origins", () => {
  it.each(TENANT_CODES)("%s's origin is a host that shows that same site", (site) => {
    const origin = new URL(CANONICAL_ORIGINS[site]);
    expect(origin.protocol).toBe("https:");
    expect(resolveClientSite(origin.host)).toBe(site);
  });

  it("builds absolute URLs on the site's origin", () => {
    expect(canonicalUrl("UK", "/")).toBe("https://uk-client.ilovelawyer.com/");
    expect(canonicalUrl("KR", "/terms")).toBe("https://kr-client.ilovelawyer.com/terms");
  });
});
