"use client";

import type { MouseEvent } from "react";
import Link from "next/link";
import { LanguageSegmented } from "@/components/site/language-toggle";
import { ThemeSegmented } from "@/components/site/theme-toggle";
import { landingAccountLinks } from "@/lib/marketing/landing-nav";
import type { HeaderViewProps } from "./header";
import { useLandingContent } from "./landing-content";
import { useHeaderMenu } from "./use-header-menu";
import { StartCaseLink } from "./visitor-links";

const MENU_ITEM = "flex min-h-[52px] items-center px-4 text-[20px] tracking-[-0.02em]";

export function LandingHeaderMobile({ solid, signedIn, onAnchor, headerRef }: HeaderViewProps) {
  const { nav } = useLandingContent();
  const { open, toggle, close, button, menu } = useHeaderMenu();
  const [account, start] = landingAccountLinks(signedIn, nav);
  const onMenuAnchor = (e: MouseEvent<HTMLAnchorElement>) => {
    close();
    onAnchor(e);
  };

  return (
    <>
      {/* data-opaque: once solid, the phone header is fully opaque, so the page's text never shows
          through behind the logo (the see-through blur isn't drawn on every phone browser). */}
      <header
        ref={headerRef}
        data-solid={solid}
        data-opaque
        className="landing-header fixed inset-x-0 top-0 z-60 flex items-center justify-between gap-4 px-4 py-2.5"
      >
        <a href="#top" onClick={onAnchor} className="font-display whitespace-nowrap text-[20px] tracking-[-0.02em]">
          ilovelawyer
        </a>
        <div className="flex flex-none items-center gap-2">
          <button
            ref={button}
            type="button"
            onClick={toggle}
            aria-expanded={open}
            aria-controls="landing-menu"
            aria-label={nav.menu}
            className="flex size-11 flex-col items-center justify-center gap-[5px] rounded-full border border-(--hbd) bg-transparent p-0 text-(--hc)"
          >
            <span className="h-[1.5px] w-4 bg-current" />
            <span className="h-[1.5px] w-4 bg-current" />
          </button>
        </div>
      </header>
      {open && (
        <nav
          ref={menu}
          id="landing-menu"
          aria-label={nav.menu}
          className="fixed inset-x-3 top-[70px] z-59 flex flex-col rounded-[22px] border border-(--band-ink)/14 bg-(--band)/96 p-2 text-(--band-ink) backdrop-blur-md"
        >
          <a href="#how" onClick={onMenuAnchor} className={MENU_ITEM}>
            {nav.how}
          </a>
          <a href="#faq" onClick={onMenuAnchor} className={MENU_ITEM}>
            {nav.faq}
          </a>
          <Link href={account.href} onClick={() => close()} className={`${MENU_ITEM} border-t border-(--band-ink)/12`}>
            {account.label}
          </Link>
          <StartCaseLink onClick={() => close()} className={MENU_ITEM}>
            {start.label}
          </StartCaseLink>
          <div className="flex flex-wrap items-center gap-2 border-t border-(--band-ink)/12 px-3 pb-2 pt-3">
            <LanguageSegmented tone="band" size="lg" />
            <ThemeSegmented tone="band" size="lg" />
          </div>
        </nav>
      )}
    </>
  );
}
