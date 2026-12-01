import type { Metadata } from "next";
import { LegalPage } from "@/components/landing/legal-page";
import { privacyFor } from "@/lib/marketing/legal-pages";
import { publicPageSeo } from "@/lib/seo/page-seo";
import { requestHost } from "@/lib/seo/server";
import { serverSiteAndLang } from "@/lib/tenant/server-site";

// Whether search engines index it depends on the site (lib/seo/indexable.ts). Read inside the
// landing layout's Suspense.
export async function generateMetadata(): Promise<Metadata> {
  const { site } = await serverSiteAndLang();
  const page = privacyFor();
  const title = `${page.title} | ilovelawyer`;
  const { robots, alternates, url } = publicPageSeo(await requestHost(), site, "/privacy");
  return { title, description: page.description, robots, alternates, openGraph: { title, description: page.description, type: "website", siteName: "ilovelawyer", url } };
}

export default function PrivacyPage() {
  const page = privacyFor();
  return <LegalPage title={page.title} updated={page.updated} sections={page.sections} />;
}
