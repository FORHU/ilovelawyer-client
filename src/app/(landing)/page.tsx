import { Suspense } from "react";
import type { Metadata } from "next";
import { Closing, LandingFooter } from "@/components/landing/closing";
import { ConsultationChecklist } from "@/components/landing/consultation-checklist";
import { LandingContentProvider } from "@/components/landing/landing-content";
import { LandingHeader } from "@/components/landing/header";
import { ScrollRestorer } from "@/components/landing/scroll-restorer";
import { SiteLanding } from "@/components/landing/site-landing";
import { Story } from "@/components/landing/story";
import { SupportLinkRedirect } from "@/components/support/support-deep-link";
import { landingContentFor } from "@/lib/marketing/content";
import { siteLandingCopy } from "@/lib/marketing/site-landing";
import { publicPageSeo } from "@/lib/seo/page-seo";
import { requestHost } from "@/lib/seo/server";
import { serverSiteAndLang } from "@/lib/tenant/server-site";

/** The page a site shows: the full landing in the site's own words (lib/marketing/content: Korean on
 * KR unless the visitor switched to English), or a short page of its own (SiteLanding) for a site
 * whose lawyers and AI aren't open yet (PH). */
async function landingFor() {
  const { site, lang } = await serverSiteAndLang();
  return { site, lang, copy: siteLandingCopy(site, lang) };
}

// The title, description and sharing card follow the site the visitor is on (KR is Korean). Read
// inside the landing layout's Suspense, which already reads the User-Agent there.
// Whether search engines index it, and its canonical URL, follow the site (lib/seo).
export async function generateMetadata(): Promise<Metadata> {
  const { site, lang, copy } = await landingFor();
  const { robots, alternates, url } = publicPageSeo(await requestHost(), site, "/");
  if (copy) {
    const { title, description } = copy.seo;
    const locale = copy.lang.replace("-", "_");
    return {
      title,
      description,
      robots,
      alternates,
      openGraph: { title, description, type: "website", siteName: "ilovelawyer", locale, url },
      twitter: { card: "summary", title, description },
    };
  }
  const { meta } = landingContentFor(site, lang);
  return {
    title: meta.title,
    description: meta.description,
    robots,
    alternates,
    openGraph: { title: meta.title, description: meta.description, type: "website", siteName: meta.siteName, locale: meta.ogLocale, url },
    twitter: { card: "summary", title: meta.title, description: meta.description },
  };
}

export default async function LandingPage() {
  const { site, lang, copy } = await landingFor();
  if (copy) return <SiteLanding copy={copy} />;
  const content = landingContentFor(site, lang);
  // The wrapper says the page's language in the HTML the server sends: the root layout is shared by
  // every route and can't read the request, so its <html lang> stays "en".
  return (
    <LandingContentProvider tenant={site} lang={lang}>
      <div lang={content.htmlLang} className="contents">
        <LandingHeader />
        <main>
          <Story />
          <div className="relative z-1 bg-(--bg) px-4 md:px-8">
            <ConsultationChecklist copy={content.checklist} />
          </div>
          <Closing />
        </main>
        <LandingFooter />
        <ScrollRestorer />
        <Suspense fallback={null}>
          <SupportLinkRedirect />
        </Suspense>
      </div>
    </LandingContentProvider>
  );
}
