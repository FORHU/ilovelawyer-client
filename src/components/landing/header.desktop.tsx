"use client";

import Link from "next/link";
import { LanguageSegmented } from "@/components/site/language-toggle";
import { ThemeSegmented } from "@/components/site/theme-toggle";
import { landingAccountLinks } from "@/lib/marketing/landing-nav";
import type { HeaderViewProps } from "./header";
import { useLandingContent } from "./landing-content";
import { useHeaderMenu } from "./use-header-menu";
import { StartCaseLink } from "./visitor-links";

/** Every control in the bar stands 36px tall, the nav links on the left included, so the row reads
 * as one line. */
const LINK = "inline-flex h-9 items-center whitespace-nowrap px-2.5 text-[15px]";
const PILL = "inline-flex h-9 items-center whitespace-nowrap rounded-full px-4 text-[14px]";

export function LandingHeaderDesktop({ solid, signedIn, onAnchor, headerRef }: HeaderViewProps) {
  const { nav } = useLandingContent();
  const [account, start] = landingAccountLinks(signedIn, nav);
  return (
    <header
      ref={headerRef}
      data-solid={solid}
      className="landing-header fixed inset-x-0 top-0 z-60 flex items-center justify-between gap-4 px-8 py-3.5"
    >
      <div className="flex min-w-0 items-center gap-7">
        <a href="#top" onClick={onAnchor} className="font-display whitespace-nowrap text-[20px] tracking-[-0.02em]">
          ilovelawyer
        </a>
        <nav className="flex gap-1">
          <a href="#how" onClick={onAnchor} className={LINK}>
            {nav.how}
          </a>
          <a href="#faq" onClick={onAnchor} className={LINK}>
            {nav.faq}
          </a>
        </nav>
      </div>
      <div className="flex flex-none items-center gap-2">
        {/* From 1024px the language and theme switches sit in the bar. Below it the bar can't hold
            them beside the links, so both move into the ☰ menu (SettingsMenu). */}
        <LanguageSegmented tone="overlay" size="md" className="hidden lg:flex" />
        <ThemeSegmented tone="overlay" size="md" className="mr-1 hidden lg:flex" />
        <Link href={account.href} data-btn className={`${PILL} border border-(--hbd)`}>
          {account.label}
        </Link>
        <StartCaseLink data-btn className={`landing-cta ${PILL} bg-(--hb) font-medium transition-opacity duration-160 hover:opacity-85`}>
          {start.label}
        </StartCaseLink>
        <SettingsMenu label={nav.menu} />
      </div>
    </header>
  );
}

/** Below 1024px: a ☰ button that opens the language and theme switches under it. */
function SettingsMenu({ label }: { label: string }) {
  const { open, toggle, button, menu } = useHeaderMenu<HTMLDivElement>();
  return (
    <div className="relative lg:hidden">
      <button
        ref={button}
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls="landing-settings-menu"
        aria-label={label}
        className="flex size-9 flex-col items-center justify-center gap-[5px] rounded-full border border-(--hbd) bg-transparent p-0 text-(--hc)"
      >
        <span className="h-[1.5px] w-3.5 bg-current" />
        <span className="h-[1.5px] w-3.5 bg-current" />
      </button>
      {open && (
        <div
          ref={menu}
          id="landing-settings-menu"
          role="group"
          aria-label={label}
          className="absolute right-0 top-[calc(100%+10px)] flex flex-col items-start gap-2 rounded-[18px] border border-(--band-ink)/14 bg-(--band)/96 p-3 text-(--band-ink) backdrop-blur-md"
        >
          <LanguageSegmented tone="band" size="md" />
          <ThemeSegmented tone="band" size="md" />
        </div>
      )}
    </div>
  );
}
