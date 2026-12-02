"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { useT } from "@/components/site/language-provider";

export function SettingsMobile({ menu, label, children }: { menu: ReactNode; label?: string; children: ReactNode }) {
  const t = useT();
  return (
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-6">
      {label ? <>
        <Link href="/settings" className="mb-3 inline-flex min-h-11 items-center gap-2 text-sm text-ink-2 hover:text-ink">
          <ArrowLeft size={16} aria-hidden />{t("Back to Settings")}
        </Link>
        <h1 className="mb-4 font-display text-[28px]">{label}</h1>
        {children}
      </> : <>
        <h1 className="mb-6 font-display text-[34px] leading-tight">{t("Settings")}</h1>
        {menu}
      </>}
    </div>
  );
}
