"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { useLanguage } from "./language-provider";
import { Wordmark } from "./wordmark";

const subscribe = () => () => {};

/** A wrong address: the site's name, what happened and the way home. Like the signed-in app, it paints
 * once the browser has said which site and language this is, so KR never sees it in English first. */
export function NotFoundPage() {
  const { lang, t } = useLanguage();
  const inBrowser = useSyncExternalStore(subscribe, () => true, () => false);
  if (!inBrowser) return <div className="min-h-dvh bg-surface" />;
  return (
    <div lang={lang} className="flex min-h-dvh flex-col bg-surface text-ink">
      <header className="px-4 py-3 md:px-8">
        <Wordmark />
      </header>
      <main className="flex flex-1 flex-col items-center justify-center gap-4 px-4 pb-24 text-center">
        <p className="text-[13px] font-medium text-ink-2">404</p>
        <h1 className="text-balance font-display text-[32px] leading-[1.15] tracking-[-0.02em] md:text-[44px]">{t("We can't find that page")}</h1>
        <p className="max-w-[420px] text-pretty text-[16px] leading-normal text-ink-2">{t("The address may be wrong, or the page may have moved.")}</p>
        <Link href="/" className={buttonClass("dark", "lg", "no-underline")}>
          {t("Go to the home page")}
        </Link>
      </main>
    </div>
  );
}
