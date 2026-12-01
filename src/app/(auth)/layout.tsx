import { Suspense } from "react";
import type { Metadata } from "next";
import { ServerSite } from "@/components/site/server-site";
import { NOINDEX } from "@/lib/seo/page-seo";

// Sign-in pages are never in search results (lib/seo).
export const metadata: Metadata = { robots: NOINDEX };

/** Sign-in, sign-up and password pages: the site and language come from the request, so a KR
 * visitor's first paint is already the KR site in Korean (see ServerSite). */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={null}>
      <ServerSite>{children}</ServerSite>
    </Suspense>
  );
}
