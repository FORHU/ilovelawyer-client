"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { ActionMenu } from "@/components/ui/action-menu";
import { GetLawyerAction } from "@/components/case/get-lawyer-action";
import { areasLabel, regionLabel, type Case } from "@/lib/types";
import { useCaseActions } from "./use-case-actions";
import { useT } from "@/components/site/language-provider";

export function CaseHeaderDesktop({ c }: { c: Case }) {
  const router = useRouter();
  const { items, modal } = useCaseActions(c);
  const t = useT();

  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2.5 border-b border-line px-6 py-[14px]">
      <button
        type="button"
        aria-label={t("Back to cases")}
        onClick={() => router.push("/cases")}
        data-no-tap
        className="flex size-9 shrink-0 items-center justify-center rounded-full border border-line bg-surface"
      >
        <ArrowLeft size={15} />
      </button>
      <div className="min-w-0 flex-1">
        <div className="text-[10px] font-semibold uppercase tracking-[1px] text-gold">
          {areasLabel(c.areas)}
          {` · ${c.where || regionLabel(c)}`}
        </div>
        <div className="font-display text-xl leading-[1.25] tracking-[-0.02em] truncate">
          {c.title}
        </div>
      </div>
      <div className="flex shrink-0 gap-2">
        <GetLawyerAction caseId={c.id} />
        <ActionMenu
          label={t("More actions")}
          tourId="case-menu"
          items={items}
        />
      </div>
      {modal}
    </div>
  );
}
