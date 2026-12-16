"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { ActionMenu } from "@/components/ui/action-menu";
import { GetLawyerAction } from "@/components/case/get-lawyer-action";
import { areasLabel, regionLabel, type Case } from "@/lib/types";
import { useCaseActions } from "./use-case-actions";
import { useT } from "@/components/site/language-provider";

/** The phone's case header: one row (back, title, menu), plus a full-width "Get a lawyer"
 * row only when there is one. */
export function CaseHeaderMobile({ c }: { c: Case }) {
  const router = useRouter();
  const { items, modal } = useCaseActions(c);
  const t = useT();

  return (
    <div className="keyboard-hide shrink-0 border-b border-line px-3 py-2">
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label={t("Back to cases")}
          onClick={() => router.push("/cases")}
          data-no-tap
          className="flex size-11 shrink-0 items-center justify-center rounded-full active:bg-chip"
        >
          <ArrowLeft size={20} aria-hidden="true" />
        </button>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[10.5px] font-semibold uppercase tracking-[0.8px] text-gold">
            {areasLabel(c.areas)}
            {` · ${c.where || regionLabel(c)}`}
          </div>
          <h1 className="line-clamp-2 break-words font-display text-[18px] leading-[1.25] tracking-[-0.01em]">{c.title}</h1>
        </div>
        <ActionMenu label={t("More actions")} tourId="case-menu" items={items} />
      </div>
      <div className="flex empty:hidden [&:not(:empty)]:mt-2">
        <GetLawyerAction caseId={c.id} />
      </div>
      {modal}
    </div>
  );
}
