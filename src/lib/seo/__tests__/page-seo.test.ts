import { describe, it, expect } from "vitest";
import { NOINDEX, publicPageSeo } from "../page-seo";

describe("publicPageSeo", () => {
  it("indexes a turned-on page on its site's host, with its canonical there", () => {
    expect(publicPageSeo("uk-client.ilovelawyer.com", "UK", "/terms")).toEqual({
      robots: { index: true, follow: true },
      alternates: { canonical: "https://uk-client.ilovelawyer.com/terms" },
      url: "https://uk-client.ilovelawyer.com/terms",
    });
  });

  it("points the apex's copy of a UK page at the UK site's host", () => {
    expect(publicPageSeo("ilovelawyer.com", "UK", "/").alternates).toEqual({ canonical: "https://uk-client.ilovelawyer.com/" });
  });

  it("keeps a turned-off page out, with no canonical", () => {
    expect(publicPageSeo("uk-client.ilovelawyer.com", "UK", "/privacy")).toEqual({ robots: NOINDEX });
    expect(publicPageSeo("ph-client.ilovelawyer.com", "PH", "/")).toEqual({ robots: NOINDEX });
  });

  it.each(["uk-client-dev.ilovelawyer.com", "app.ilovelawyer.com", "localhost:3004", null])("never indexes anything on %s", (host) => {
    expect(publicPageSeo(host, "UK", "/")).toEqual({ robots: NOINDEX });
  });
});
