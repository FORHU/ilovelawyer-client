"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, MoreHorizontal } from "lucide-react";
import { GetLawyerAction } from "@/components/case/get-lawyer-action";
import { areasLabel, regionLabel, type Case } from "@/lib/types";
import { cn } from "@/lib/cn";
import { MainMenuButton } from "@/components/shell/main-menu";
import { CaseMenuSheet } from "./case-menu-sheet";
import { Fold } from "./fold";
import { useCaseActions } from "./use-case-actions";
import { useT } from "@/components/site/language-provider";

/** The phone's case header: one row (back, title, the main menu, the case's own menu), plus a full-width "Get a lawyer"
 * row only when there is one. `collapsed` (the client has scrolled the tab's content down, #409)
 * folds it to back, a one-line title and the menus, so the case itself gets the screen. */
export function CaseHeaderMobile({ c, collapsed = false }: { c: Case; collapsed?: boolean }) {
  const router = useRouter();
  const { items, modal } = useCaseActions(c);
  const [menuOpen, setMenuOpen] = useState(false);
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
          <Fold folded={collapsed}>
            <div className="truncate text-[10.5px] font-semibold uppercase tracking-[0.8px] text-gold">
              {areasLabel(c.areas)}
              {` · ${c.where || regionLabel(c)}`}
            </div>
          </Fold>
          <h1 className={cn("break-words font-display text-[18px] leading-[1.25] tracking-[-0.01em]", collapsed ? "line-clamp-1" : "line-clamp-2")}>{c.title}</h1>
        </div>
        <MainMenuButton />
        <button
          type="button"
          aria-label={t("More actions")}
          aria-haspopup="dialog"
          aria-expanded={menuOpen}
          data-tour="case-menu"
          onClick={() => setMenuOpen(true)}
          data-no-tap
          className="flex size-11 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-ink-2 active:bg-chip"
        >
          <MoreHorizontal size={16} aria-hidden="true" />
        </button>
      </div>
      <Fold folded={collapsed}>
        <div className="flex empty:hidden [&:not(:empty)]:mt-2">
          <GetLawyerAction caseId={c.id} />
        </div>
      </Fold>
      <CaseMenuSheet open={menuOpen} title={c.title} items={items} onClose={() => setMenuOpen(false)} />
      {modal}
    </div>
  );
}
