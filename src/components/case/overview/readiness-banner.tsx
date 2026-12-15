"use client";

import { RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { timeAgo } from "@/lib/format";
import type { CaseIntake } from "@/lib/types";
import { useSite } from "@/components/site/site-provider";
import { useT } from "@/components/site/language-provider";

export function OverviewStatus({ intake, updatePending, onUpdate }: {
  intake: CaseIntake;
  updatePending: boolean;
  onUpdate: () => void;
}) {
  const t = useT();
  const site = useSite();
  const unlimited = site.code === "KR";
  const canUpdate = site.intakeChat === "open" && intake.updates.allowed && (unlimited || intake.updates.leftToday > 0);
  if (intake.status === "RUNNING") {
    return (
      <span
        role="status"
        className="flex items-center gap-1.5 text-[12.5px] text-ink-2"
      >
        <span
          className="size-[7px] animate-pulse rounded-full bg-gold"
          aria-hidden
        />
        {t("Updating your overview — usually a minute or two")}
      </span>
    );
  }
  if (intake.status === "STALE") {
    return (
      <span className="flex flex-wrap items-center gap-2 text-[12.5px] text-warn-ink">
        <span className="size-[7px] rounded-full bg-[#b7860b]" aria-hidden />
        {t("Your overview needs updating before you can download it.")}
        <button
          type="button"
          onClick={onUpdate}
          disabled={updatePending || !canUpdate}
          data-no-tap
          className="h-7 rounded-full border border-warn-line bg-warn-bg px-3 text-xs font-semibold disabled:opacity-40 max-md:h-11 max-md:px-4"
        >
          {updatePending
            ? t("Updating…")
            : unlimited
              ? t("Update")
              : canUpdate
              ? t("Update · {remaining} left today", { remaining: intake.updates.leftToday })
              : t("No updates left today")}
        </button>
      </span>
    );
  }
  if (intake.status === "FAILED") {
    return (
      <span className="flex flex-wrap items-center gap-2 text-[12.5px] text-error-ink">
        {t("We couldn't put your overview together. Nothing was lost.")}
        <Button
          variant="soft"
          size="sm"
          onClick={onUpdate}
          disabled={updatePending}
          className="!h-7 !px-3 max-md:!h-11 max-md:!px-4"
        >
          <RotateCw size={12} aria-hidden />
          {t("Try again")}
        </Button>
      </span>
    );
  }
  if (intake.status === "READY" && intake.generatedAt) {
    return (
      <span className="flex items-center gap-1.5 text-[12.5px] text-ink-2">
        <span className="size-[7px] rounded-full bg-success" aria-hidden />
        {t("Up to date · updated {time}", { time: timeAgo(intake.generatedAt) })}
      </span>
    );
  }
  return null;
}
