import { headers } from "next/headers";

/** The host the visitor asked for. Behind the reverse proxy it arrives as X-Forwarded-Host. Reads the
 * request: with cacheComponents, call it only where the request is already read (the landing pages,
 * robots.ts, sitemap.ts). */
export async function requestHost(): Promise<string | null> {
  const h = await headers();
  return h.get("x-forwarded-host") ?? h.get("host");
}
