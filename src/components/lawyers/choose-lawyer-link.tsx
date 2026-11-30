"use client";

import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { useT } from "@/components/site/language-provider";
import { useMarketplaceCase } from "@/lib/lawyers/marketplace";

/** Carry the current case into the existing directory and the selected lawyer's request panel. */
export function ChooseLawyerLink({ caseId, onChoose }: { caseId: string; onChoose?: () => void }) {
  const t = useT();
  return (
    <Link href="/lawyers" className={buttonClass("soft", "md")} onClick={() => {
      useMarketplaceCase.getState().set(caseId);
      onChoose?.();
    }}>
      {t("Choose a lawyer for this consultation")}
    </Link>
  );
}
