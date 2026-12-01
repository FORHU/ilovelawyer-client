import type { Metadata } from "next";
import { LegalPage } from "@/components/landing/legal-page";
import { refundsFor } from "@/lib/marketing/legal-pages";
import { publicPageSeo } from "@/lib/seo/page-seo";
import { requestHost } from "@/lib/seo/server";
import { serverSiteAndLang } from "@/lib/tenant/server-site";

export async function generateMetadata(): Promise<Metadata> {
  const { site, lang } = await serverSiteAndLang();
  const page = refundsFor(site, lang);
  const title = `${page.title} | ilovelawyer`;
  const { robots, alternates, url } = publicPageSeo(await requestHost(), site, "/refunds");
  return { title, description: page.description, robots, alternates, openGraph: { title, description: page.description, type: "website", siteName: "ilovelawyer", url } };
}

// Reads the request's host, like /terms (the landing layout's Suspense covers it).
export default async function RefundsPage() {
  const { site, lang } = await serverSiteAndLang();
  const page = refundsFor(site, lang);
  return <LegalPage title={page.title} updated={page.updated} sections={page.sections} />;
}
