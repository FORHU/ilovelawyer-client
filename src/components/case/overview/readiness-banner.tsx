"use client";

import type { CSSProperties } from "react";
import { ArrowRight, Check, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { timeAgo } from "@/lib/format";
import { caseBasics } from "@/lib/cases/basics";
import type { Case, CaseIntake } from "@/lib/types";
import { useSite } from "@/components/site/site-provider";
import { useT } from "@/components/site/language-provider";

/** Where the case stands at the top of the Overview: how many of the things a lawyer needs are in,
 * whether the overview is current, and the one next step. The "things a lawyer needs" are the API's
 * own completeness criteria when it has them; otherwise the five basics worked out from what the
 * client has given so far (lib/cases/basics.ts), which say what is covered, not that a case is ready. */
export function ReadinessBanner({
  c,
  intake,
  updatePending,
  onUpdate,
  onContinue,
}: {
  c: Case;
  intake: CaseIntake;
  updatePending: boolean;
  onUpdate: () => void;
  onContinue: () => void;
}) {
  // An empty list from the API is as good as none: there is nothing to count.
  const site = useSite();
  const fromApi = !intake.basics?.length && !!intake.completeness?.criteria.length;
  const lawyerReady = intake.completeness?.ready === true;
  const criteria = fromApi ? intake.completeness!.criteria : intake.basics ?? caseBasics(c, intake, site.regionQuestion);
  // The overview is read from the interview, so Update and "Continue the interview" go with the
  // site's intake chat, as the Overview itself does (overview.desktop/mobile) and as the API's own
  // guard on Update does (requireClientIntake). Not `additionalAi`: PH has the interview without
  // the extra AI, and gating on that left every PH case with a dead button (#443).
  const aiOpen = site.intakeChat === "open";
  const met = criteria.filter((cr) => cr.met).length;
  const left = criteria.length - met;
  // KR has no daily limit on updates (#291), so there's no count to show or run out of.
  const unlimited = site.code === "KR";
  const t = useT();

  return (
    <section
      aria-label={t("Where your case stands")}
      className="flex flex-wrap items-center gap-x-6 gap-y-5 rounded-modal border border-line bg-subtle px-5 py-[22px] md:px-6"
    >
      <div className="flex min-w-0 flex-[999_1_420px] flex-col gap-3">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="text-[10px] font-semibold uppercase tracking-[1px] text-ink-2">
            {lawyerReady ? t("Ready for a lawyer") : fromApi ? t("Lawyer readiness") : t("Your case so far")}
          </span>
          <span className="font-display text-[22px] tracking-[-0.02em]">
            {fromApi ? t("{met} of {total} things a lawyer needs", { met, total: criteria.length }) : t("{met} of {total} basics covered", { met, total: criteria.length })}
          </span>
        </div>
        {/* Bars and labels are two rows on the same column track, so each label starts at its own
         * bar's left edge. Where those columns are too narrow to read a label in (the phone, and a
         * tablet beside the sidebar, #409), only the bars keep the row and the labels stack one per
         * line underneath. The switch goes by the banner's own width, not the screen's, and needs
         * more room the more labels there are, so a column is never squeezed under about 100 px:
         * enough for the longest Korean label on two lines. */}
        <div
          className="@container flex flex-col gap-2"
          style={{ "--readiness-cols": criteria.length } as CSSProperties}
        >
          <div
            className="grid grid-cols-[repeat(var(--readiness-cols),minmax(0,1fr))] gap-1"
            aria-hidden
          >
            {criteria.map((cr) => (
              <span
                key={cr.key}
                className={cn(
                  "h-1.5 rounded-full",
                  cr.met ? "bg-gold" : "bg-line",
                )}
              />
            ))}
          </div>
          <ul className={cn("grid grid-cols-1 justify-items-start gap-1", labelColumns(criteria.length))}>
            {criteria.map((cr) => (
              <li
                key={cr.key}
                className={cn(
                  "flex max-w-full items-center gap-1 break-words rounded-full px-2 py-1 text-xs",
                  cr.met
                    ? "bg-success-bg text-success-ink"
                    : "border border-dashed border-line-input text-ink",
                )}
              >
                {cr.met && <Check size={12} strokeWidth={2.5} className="shrink-0" aria-hidden />}
                {fromApi ? cr.label : t(cr.label)}
                <span className="sr-only">
                  {cr.met ? t(" — done") : t(" — still needed")}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="flex min-w-[240px] flex-[1_1_240px] flex-col items-start gap-2.5">
        <Translating intake={intake} />
        <Freshness
          intake={intake}
          control={updateControl({ aiOpen, unlimited, updates: intake.updates, pending: updatePending })}
          updatePending={updatePending}
          onUpdate={onUpdate}
        />
        {aiOpen && (
          <Button variant="dark" size="md" onClick={onContinue}>
            {t("Continue the interview")}
            <ArrowRight size={14} aria-hidden />
          </Button>
        )}
        <span className="text-xs text-ink-2">
          {!aiOpen
            ? left === 0
              ? t("The basics are covered.")
              : t("{left} of the basics still to cover. Add them in the case details.", { left })
            : left === 0
              ? lawyerReady
                ? t("You have what a lawyer needs to get started.")
                : t("The basics are covered. Keep going in the interview to add the detail.")
              : fromApi
                ? left === 1 ? t("1 thing left before we can suggest the right lawyer.") : t("{left} things left before we can suggest the right lawyer.", { left })
                : left === 1 ? t("1 of the basics still to cover — the interview will ask about it.") : t("{left} of the basics still to cover — the interview will ask about them.", { left })}
        </span>
      </div>
    </section>
  );
}

/** From what width of the banner the labels sit in columns under their bars (see above). Whole
 * class names, so Tailwind finds them. */
function labelColumns(count: number): string {
  if (count <= 4) return "@min-[28rem]:grid-cols-[repeat(var(--readiness-cols),minmax(0,1fr))]";
  if (count === 5) return "@min-[34rem]:grid-cols-[repeat(var(--readiness-cols),minmax(0,1fr))]";
  if (count === 6) return "@min-[40rem]:grid-cols-[repeat(var(--readiness-cols),minmax(0,1fr))]";
  return "@min-[48rem]:grid-cols-[repeat(var(--readiness-cols),minmax(0,1fr))]";
}

/** The Overview is in another language than the app, and is being put into it (KR). */
function Translating({ intake }: { intake: CaseIntake }) {
  const t = useT();
  if (!intake.translation || intake.status === "RUNNING") return null;
  return (
    <span role="status" className="flex items-center gap-1.5 text-[12.5px] text-ink-2">
      {intake.translation === "PENDING" && <span className="size-[7px] animate-pulse rounded-full bg-gold" aria-hidden />}
      {intake.translation === "PENDING"
        ? t("Translating your overview…")
        : t("We couldn't translate your overview just now, so some of it is shown as it was written.")}
    </span>
  );
}

/** What the stale overview offers beside "Your latest message isn't included yet". A site with no
 * interview has nothing for the client to press, so it says the overview updates on its own. "No
 * updates left today" only when today's count is really used up (#443): a run already going
 * (`allowed` false) disables the button without claiming the client ran out. A case past its AI
 * budget says so, since the API would refuse the press (402) and starts no update by itself. */
export type UpdateControl =
  | { kind: "automatic" }
  | { kind: "button"; disabled: boolean; label: "updating" | "update" | "update-count" | "none-left" | "budget-reached"; leftToday: number };

export function updateControl({ aiOpen, unlimited, updates, pending }: {
  aiOpen: boolean;
  unlimited: boolean;
  updates: CaseIntake["updates"];
  pending: boolean;
}): UpdateControl {
  if (!aiOpen) return { kind: "automatic" };
  const budgetReached = !unlimited && updates.budgetReached === true;
  const noneLeft = !unlimited && updates.leftToday <= 0;
  const label = pending ? "updating" : unlimited ? "update" : budgetReached ? "budget-reached" : noneLeft ? "none-left" : "update-count";
  return { kind: "button", disabled: pending || !updates.allowed || noneLeft || budgetReached, label, leftToday: updates.leftToday };
}

function Freshness({
  intake,
  control,
  updatePending,
  onUpdate,
}: {
  intake: CaseIntake;
  control: UpdateControl;
  updatePending: boolean;
  onUpdate: () => void;
}) {
  const t = useT();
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
        {t("Your latest message isn't included yet")}
        {control.kind === "automatic" ? (
          <span className="text-ink-2">{t("Your overview updates on its own")}</span>
        ) : (
          <button
            type="button"
            onClick={onUpdate}
            disabled={control.disabled}
            data-no-tap
            className="h-7 rounded-full border border-warn-line bg-warn-bg px-3 text-xs font-semibold disabled:opacity-40 max-md:h-11 max-md:px-4"
          >
            {control.label === "updating"
              ? t("Updating…")
              : control.label === "update"
                ? t("Update")
                : control.label === "budget-reached"
                  ? t("This case's AI limit is used up")
                  : control.label === "none-left"
                    ? t("No updates left today")
                    : t("Update · {remaining} left today", { remaining: control.leftToday })}
          </button>
        )}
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
