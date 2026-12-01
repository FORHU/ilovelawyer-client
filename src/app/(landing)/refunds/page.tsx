import type { Metadata } from "next";
import { LegalPage } from "@/components/landing/legal-page";
import { refundsFor } from "@/lib/marketing/legal-pages";
import { ogImages } from "@/lib/seo/og";
import { publicPageSeo } from "@/lib/seo/page-seo";
import { requestHost } from "@/lib/seo/server";
import { serverSiteAndLang } from "@/lib/tenant/server-site";

export async function generateMetadata(): Promise<Metadata> {
  const { site, lang } = await serverSiteAndLang();
  const page = refundsFor(site, lang);
  const title = `${page.title} | ilovelawyer`;
  const { description } = page;
  const host = await requestHost();
  const { robots, alternates, url } = publicPageSeo(host, site, "/refunds");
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

// Reads the request's host, like /terms (the landing layout's Suspense covers it).
export default async function RefundsPage() {
  const { site, lang } = await serverSiteAndLang();
  const page = refundsFor(site, lang);
  return <LegalPage title={page.title} updated={page.updated} sections={page.sections} />;
}
