"use client";

import { Check } from "lucide-react";
import { ChosenLawyerBanner } from "@/components/cases/chosen-lawyer-banner";
import { Button } from "@/components/ui/button";
import { ErrorBox } from "@/components/ui/banner";
import { TourHint } from "@/components/tour/tour-hint";
import { StepBudget, StepDetails, StepDocuments, StepPeople } from "@/components/wizard/steps";
import { cn } from "@/lib/cn";
import { WIZARD_STEPS, useWizard } from "@/lib/wizard-store";
import type { NewCaseFormProps } from "./new-case-form";
import { useT } from "@/components/site/language-provider";
import { msg } from "@/lib/i18n/msg";
import { krAiNoticePending } from "@/lib/consent/kr-ai";
import { useKrAiTransferNotice } from "@/lib/consent/kr-ai-query";
import { useSite } from "@/components/site/site-provider";

const STEPS = [
  { numeral: "I", title: msg("Case details"), hint: msg("Title and place") },
  { numeral: "II", title: msg("People involved"), hint: msg("Your side and the others") },
  { numeral: "III", title: msg("Budget"), hint: msg("What you can spend. Optional") },
  { numeral: "IV", title: msg("Documents"), hint: msg("Files for the AI to read") },
];

export function NewCaseFormDesktop({ included, creating, error, onBack, onNext, onChat }: NewCaseFormProps) {
  const wiz = useWizard();
  const { step, maxStep, title, region, side, budget } = wiz;
  const { regionQuestion, code } = useSite();
  const notice = useKrAiTransferNotice(code === "KR");
  const kr = code === "KR";
  const t = useT();
  const stepDone = (n: number) => (n === 1 ? !!title.trim() && (!regionQuestion || !!region) : n === 2 ? !!side : n === 3 ? !!budget.choice || !!budget.fee : false);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">
      <div className="mx-auto grid w-full max-w-[1080px] grid-cols-1 items-start gap-5 px-4 py-7 md:grid-cols-[260px_minmax(0,1fr)] md:gap-12 md:px-10">
        <div className="flex flex-col gap-5">
          <div className="hidden flex-col gap-2.5 md:flex">
            <h1 className="font-display text-[40px] font-normal leading-none tracking-[-0.02em]">
              {t("New case")}
            </h1>
            <p className="text-[13px] leading-[1.6] text-ink-2">
              {kr ? t("Describe the case, name the parties and add any supporting documents.") : t("Tell us what happened, who is involved, what you can spend, and add your documents. You can edit everything later. A case is free and includes {included} chat credits.", { included })}
            </p>
            {onChat && (
              <button
                type="button"
                onClick={onChat}
                data-no-tap
                className="min-h-11 self-start text-[13px] font-semibold underline underline-offset-4 hover:text-gold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
              >
                {krAiNoticePending(code, notice.data) ? t("Back to your story") : t("Chat with us instead")}
              </button>
            )}
          </div>
          <ChosenLawyerBanner />
          <ol className="flex flex-row justify-between gap-1 md:flex-col">
            {STEPS.map((s, i) => {
              const n = i + 1;
              if (kr && n === 3) return null;
              const done = n < step && stepDone(n);
              const cur = n === step;
              return (
                <li key={s.numeral} className="flex-1 md:flex-none">
                  <button
                    type="button"
                    onClick={() => wiz.goTo(n)}
                    disabled={n > maxStep}
                    aria-current={cur ? "step" : undefined}
                    data-no-tap
                    className="flex w-full flex-col items-center gap-3 py-3 text-center disabled:cursor-default md:flex-row md:border-t md:border-line md:text-left"
                  >
                    <span
                      className={cn(
                        "box-border flex size-[26px] shrink-0 items-center justify-center rounded-full border font-display text-xs",
                        done
                          ? "border-gold bg-gold text-white"
                          : cur
                            ? "border-gold bg-surface text-gold"
                            : "border-line-input bg-surface text-muted",
                      )}
                    >
                      {done ? <Check size={13} strokeWidth={3} /> : kr && n === 4 ? "III" : s.numeral}
                    </span>
                    <span>
                      <span
                        className={cn(
                          "block text-[13px] font-medium",
                          done || cur ? "text-ink" : "text-muted",
                        )}
                      >
                        {t(s.title)}
                      </span>
                      <span className="mt-0.5 hidden text-[11.5px] text-muted md:block">
                        {krAiNoticePending(code, notice.data) && n === 4 ? t("Supporting documents") : t(s.hint)}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          {step === 1 && <TourHint form />}
          {step === 1 && <StepDetails />}
          {step === 2 && <StepPeople />}
          {step === 3 && <StepBudget />}
          {step === 4 && <StepDocuments />}
          {error && <ErrorBox message={error} />}

          <div className="sticky bottom-0 z-[2] -mx-4 flex items-center justify-between gap-2.5 border-t border-line bg-surface px-4 pb-[30px] pt-3 md:static md:mx-0 md:border-t-0 md:bg-transparent md:p-0">
            <Button variant="outline" onClick={onBack}>
              {t("Back")}
            </Button>
            <div className="flex items-center gap-3.5">
              <div className="hidden text-xs text-muted md:block">
                {!kr && t("Free · includes {included} chat credits", { included })}
              </div>
              <Button className="px-[26px] disabled:!opacity-60" onClick={onNext} disabled={creating}>
                {step < WIZARD_STEPS ? t("Continue") : creating ? t("Creating…") : t("Create case")}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
