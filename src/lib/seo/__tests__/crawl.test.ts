import { describe, it, expect } from "vitest";
import { robotsFor, sitemapFor, PRIVATE_PATHS } from "../crawl";

describe("robots.txt", () => {
  it.each(["uk-client-dev.ilovelawyer.com", "app-dev.ilovelawyer.com", "app.ilovelawyer.com", "localhost:3004", "kr-client.ilovelawyer.localhost:3004", null])(
    "lets crawlers fetch %s's public pages, so they can read its noindex, and names no sitemap",
    (host) => {
      const robots = robotsFor(host);
      expect(robots).toEqual({ rules: { userAgent: "*", allow: "/", disallow: PRIVATE_PATHS } });
      expect(robots.rules).not.toMatchObject({ disallow: "/" });
    },
  );

  it("lets crawlers into a site's host, except its private areas, and names its sitemap", () => {
    expect(robotsFor("kr-client.ilovelawyer.com")).toEqual({
      rules: { userAgent: "*", allow: "/", disallow: PRIVATE_PATHS },
      sitemap: "https://kr-client.ilovelawyer.com/sitemap.xml",
    });
  });

  it("keeps documents and the signed-in app private, but not the sign-in pages (their noindex must be seen)", () => {
    expect(PRIVATE_PATHS).toEqual(expect.arrayContaining(["/files/", "/cases", "/settings", "/payments", "/start"]));
    expect(PRIVATE_PATHS).not.toContain("/login");
  });

  it("names no sitemap on the apex, whose pages point at the UK site", () => {
    const robots = robotsFor("ilovelawyer.com");
    expect(robots.rules).toEqual({ userAgent: "*", allow: "/", disallow: PRIVATE_PATHS });
    expect(robots.sitemap).toBeUndefined();
  });
});

describe("sitemap.xml", () => {
  it("lists the UK site's indexed pages", () => {
    expect(sitemapFor("uk-client.ilovelawyer.com")).toEqual([
      { url: "https://uk-client.ilovelawyer.com/" },
      { url: "https://uk-client.ilovelawyer.com/terms" },
    ]);
  });

  it("lists the Korean site's indexed pages", () => {
    expect(sitemapFor("kr-client.ilovelawyer.com").map((e) => e.url)).toEqual([
      "https://kr-client.ilovelawyer.com/",
      "https://kr-client.ilovelawyer.com/terms",
      "https://kr-client.ilovelawyer.com/refunds",
    ]);
  });

  it("is empty for the Philippine site until it opens", () => {
    expect(sitemapFor("ph-client.ilovelawyer.com")).toEqual([]);
  });

  it.each(["ilovelawyer.com", "uk-client-dev.ilovelawyer.com", "localhost:3004", null])("is empty on %s", (host) => {
    expect(sitemapFor(host)).toEqual([]);
  });
});
