"use client";

import Link from "next/link";
import { ThemeSegmented } from "@/components/site/theme-toggle";
import { Wordmark } from "@/components/site/wordmark";
import { SUPPORT_EMAIL } from "@/lib/marketing/copy";
import type { SiteLandingCopy } from "@/lib/marketing/site-landing";
import { SocialLinks } from "./social-links";
import { AccountLink, StartCaseLink } from "./visitor-links";

// The header and footer of a site with a short landing of its own (PH): the same on its landing
// (SiteLanding) and its Terms, Privacy and Refunds pages (LegalPage), so they can't drift apart (#447).

export function SiteHeader({ copy, className = "" }: { copy: SiteLandingCopy; className?: string }) {
  return (
    <header className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 md:px-8 ${className}`}>
      <Wordmark />
      <div className="flex items-center gap-2">
        <ThemeSegmented tone="band" size="md" />
        <AccountLink
          signIn={copy.signIn}
          myCases={copy.myCases}
          data-btn
          className="inline-flex h-9 items-center whitespace-nowrap rounded-full border border-(--line) px-4 text-[14px]"
        />
        <StartCaseLink data-btn className="inline-flex h-9 items-center whitespace-nowrap rounded-full bg-(--ink) px-4 text-[14px] font-medium text-(--bg)! transition-opacity duration-160 hover:opacity-85">
          {copy.start}
        </StartCaseLink>
      </div>
    </header>
  );
}

export function SiteFooter({ copy }: { copy: SiteLandingCopy }) {
  return (
    <footer className="border-t border-(--line) px-4 py-8 md:px-8">
      <div className="mx-auto flex w-full max-w-[1100px] flex-col gap-4 text-[14px] md:flex-row md:items-center md:justify-between">
        <div className="flex max-w-[460px] flex-col gap-2 text-(--muted)">
          <span>{copy.disclaimer}</span>
          <SocialLinks className="-ms-2.5" />
        </div>
        <nav aria-label={copy.legal.label} className="flex flex-wrap gap-x-5 gap-y-2">
          <Link href="/terms">{copy.legal.terms}</Link>
          <Link href="/privacy">{copy.legal.privacy}</Link>
          <Link href="/refunds">{copy.legal.refunds}</Link>
          <a href={`mailto:${SUPPORT_EMAIL}`} className="break-all">
            {SUPPORT_EMAIL}
          </a>
        </nav>
      </div>
    </footer>
  );
}
