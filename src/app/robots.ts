import type { MetadataRoute } from "next";
import { robotsFor } from "@/lib/seo/crawl";
import { requestHost } from "@/lib/seo/server";

// One deploy serves every site, so robots.txt depends on the host it's asked on (lib/seo/crawl.ts).
// Reading the request makes this route dynamic.
export default async function robots(): Promise<MetadataRoute.Robots> {
  return robotsFor(await requestHost());
}
