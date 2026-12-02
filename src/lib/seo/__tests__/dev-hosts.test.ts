import { describe, it, expect } from "vitest";
import { DEV_HOST_PATTERN } from "../dev-hosts";
import { isProductionHost } from "../origins";

// Next matches a `has: host` value as ^value$ against the Host header without its port
// (next/dist/shared/lib/router/utils/prepare-destination.js), so the test does the same.
const matchesDevHost = (host: string) => new RegExp(`^${DEV_HOST_PATTERN}$`).test(host.split(":")[0]!.toLowerCase());

describe("the X-Robots-Tag dev host pattern", () => {
  it.each(["uk-client-dev.ilovelawyer.com", "kr-client-dev.ilovelawyer.com", "ph-client-dev.ilovelawyer.com", "app-dev.ilovelawyer.com", "app.ilovelawyer.com", "UK-Client-Dev.ilovelawyer.com:443"])(
    "matches %s",
    (host) => expect(matchesDevHost(host)).toBe(true),
  );

  // A match on any of these would take production out of search.
  it.each(["uk-client.ilovelawyer.com", "kr-client.ilovelawyer.com", "ph-client.ilovelawyer.com", "ilovelawyer.com", "www.ilovelawyer.com", "localhost", "uk-client.ilovelawyer.localhost", "x-dev.ilovelawyer.com.evil.com", "app.ilovelawyer.com.evil.com"])(
    "never matches %s",
    (host) => expect(matchesDevHost(host)).toBe(false),
  );

  it("never matches a host search engines may index", () => {
    for (const host of ["uk-client-dev.ilovelawyer.com", "app-dev.ilovelawyer.com", "app.ilovelawyer.com"]) {
      expect(isProductionHost(host)).toBe(false);
    }
  });
});
