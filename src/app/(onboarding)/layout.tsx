import { Suspense } from "react";
import type { Metadata } from "next";
import { ServerSite } from "@/components/site/server-site";
import { NOINDEX } from "@/lib/seo/page-seo";

// The new-client flow is never in search results (lib/seo).
export const metadata: Metadata = { robots: NOINDEX };

/** The new-client flow's own pages (Welcome, the privacy step): no app shell around them, and the
 * site and language from the request, so a KR visitor's first paint is already Korean. */
export default function OnboardingLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-page" />}>
      <ServerSite>{children}</ServerSite>
    </Suspense>
  );
}
