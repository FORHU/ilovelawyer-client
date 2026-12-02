"use client";

import type { ReactNode } from "react";
import { useT } from "@/components/site/language-provider";

export function SettingsDesktop({ menu, label, children }: { menu: ReactNode; label?: string; children: ReactNode }) {
  const t = useT();
  return (
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
      <div className="mx-auto w-full max-w-[1024px] px-5 py-6 md:px-10 md:py-9">
        <h1 className="mb-6 font-display text-[34px] leading-tight">{t("Settings")}</h1>
        <div className="grid grid-cols-[minmax(155px,216px)_minmax(0,680px)] items-start gap-8">
          {menu}
          <section aria-label={label} className="min-w-0">
            <h2 className="mb-4 font-display text-[26px]">{label}</h2>
            {children}
          </section>
        </div>
      </div>
    </div>
  );
}
