import type { Metadata } from "next";
import { LegalPage } from "@/components/landing/legal-page";
import { privacyFor } from "@/lib/marketing/privacy";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { privacySiteForHost } from "@/lib/tenant/resolve-host";
import { langFor, readLangCookie } from "@/lib/i18n/language";
import { ogImages } from "@/lib/seo/og";
import { publicPageSeo } from "@/lib/seo/page-seo";
import { fetchKrAiTransferNotice } from "@/lib/consent/kr-ai";

async function requestNotice() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const site = privacySiteForHost(host);
  if (!site) notFound();
  const notice = site === "KR" ? await fetchKrAiTransferNotice().catch(() => null) : null;
  return { host, site, page: privacyFor(site, langFor(site, readLangCookie(h.get("cookie"))), notice) };
}

// Whether search engines index it depends on the site (lib/seo/indexable.ts).
export async function generateMetadata(): Promise<Metadata> {
  const { host, site, page } = await requestNotice();
  const title = `${page.title} | ilovelawyer`;
  const { description } = page;
  const { robots, alternates, url } = publicPageSeo(host, site, "/privacy");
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

// Reads the request's host, like /terms and /refunds (the landing layout's Suspense covers it).
export default async function PrivacyPage() {
  const { page } = await requestNotice();
  return <LegalPage showBack title={page.title} updated={page.updated} sections={page.sections} />;
}
