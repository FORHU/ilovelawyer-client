import type { Metadata } from "next";
import { LegalPage } from "@/components/landing/legal-page";
import { getClientTerms } from "@/lib/auth/terms";
import { termsToLegalSections } from "@/lib/marketing/copy";
import { termsSeo } from "@/lib/marketing/legal-pages";
import { ogImages } from "@/lib/seo/og";
import { publicPageSeo } from "@/lib/seo/page-seo";
import { requestHost } from "@/lib/seo/server";
import { serverSiteAndLang } from "@/lib/tenant/server-site";

// The site's own title and description, and whether search engines index it (lib/seo). Read inside
// the landing layout's Suspense, like the page.
export async function generateMetadata(): Promise<Metadata> {
  const { site, lang } = await serverSiteAndLang();
  const { title, description } = termsSeo(site, lang);
  const host = await requestHost();
  const { robots, alternates, url } = publicPageSeo(host, site, "/terms");
  const images = ogImages(host, site, title);
  return {
    title,
    description,
    robots,
    alternates,
    openGraph: { title, description, type: "website", siteName: "ilovelawyer", url, images: images.openGraph },
    twitter: { card: "summary_large_image", title, description, images: images.twitter },
  };
}

// The same source as the sign-up dialog, so the two can't drift apart. The site's own governing law:
// an account is opened in the site it signs up on. (The landing layout's Suspense covers this read.)
export default async function TermsPage() {
  const { site, lang } = await serverSiteAndLang();
  const terms = getClientTerms(site, lang);
  return <LegalPage title={lang === "ko" ? terms.title : "Terms"} updated={terms.effectiveDate} sections={termsToLegalSections(terms.sections)} />;
}
