import type { Metadata } from "next";
import { LegalPage } from "@/components/landing/legal-page";
import { privacyFor } from "@/lib/marketing/privacy";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { privacySiteForHost } from "@/lib/tenant/resolve-host";
import { langFor, readLangCookie } from "@/lib/i18n/language";

async function requestNotice() {
  const h = await headers();
  const site = privacySiteForHost(h.get("x-forwarded-host") ?? h.get("host"));
  if (!site) notFound();
  return privacyFor(site, langFor(site, readLangCookie(h.get("cookie"))));
}

export async function generateMetadata(): Promise<Metadata> {
  const page = await requestNotice();
  return { title: `${page.title} | ilovelawyer`, description: page.description };
}

// Reads the request's host, like /terms and /refunds (the landing layout's Suspense covers it).
export default async function PrivacyPage() {
  const page = await requestNotice();
  return <LegalPage title={page.title} updated={page.updated} sections={page.sections} />;
}
