import type { MetadataRoute } from "next";
import { sitemapFor } from "@/lib/seo/crawl";
import { requestHost } from "@/lib/seo/server";

// Each site's own sitemap, by the host it's asked on (lib/seo/crawl.ts). Reading the request makes
// this route dynamic.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  return sitemapFor(await requestHost());
}
