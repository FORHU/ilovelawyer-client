import type { Metadata } from "next";
import { LegalPage } from "@/components/landing/legal-page";
import { privacyFor } from "@/lib/marketing/privacy";
import { serverSiteAndLang } from "@/lib/tenant/server-site";

export async function generateMetadata(): Promise<Metadata> {
  const { site, lang } = await serverSiteAndLang();
  const page = privacyFor(site, lang);
  return { title: `${page.title} | ilovelawyer`, description: page.description };
}

// Reads the request's host, like /terms and /refunds (the landing layout's Suspense covers it).
export default async function PrivacyPage() {
  const { site, lang } = await serverSiteAndLang();
  const page = privacyFor(site, lang);
  return <LegalPage title={page.title} updated={page.updated} sections={page.sections} />;
}
