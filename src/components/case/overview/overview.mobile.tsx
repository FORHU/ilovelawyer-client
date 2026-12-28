"use client";

import { ErrorBox } from "@/components/ui/banner";
import { ScreenScroller } from "@/components/shell/pull-to-refresh";
import { CaseDetails } from "@/components/case/overview/case-details";
import { ReadinessBanner } from "@/components/case/overview/readiness-banner";
import { DownloadSummaryButton } from "./download-summary";
import { InviteOwnLawyerCard } from "./invite-own-lawyer-card";
import { buildSections, ChosenLawyerCard, GetLawyerCard, NothingYet } from "./overview-sections";
import type { OverviewProps } from "./overview";
import { CaseTimeline } from "./case-timeline";
import { useOverview } from "./use-overview";
import { useT } from "@/components/site/language-provider";
import { useSite } from "@/components/site/site-provider";

/** The phone's Overview: one column, in the order a client acts on it. Where the case stands, then
 * what is still needed and the dates coming up, then what to double-check; the longer record
 * (summary, timeline, facts, people, goals, questions) follows, then the case details, the
 * way to get a lawyer and the case summary download. */
export function OverviewMobile({ c, onOpenDocument, onOpenChat, onOpenLawyer }: OverviewProps) {
  const { intake, error, running, updatePending, updateError, onUpdate } = useOverview(c);
  const t = useT();
  const site = useSite();
  const aiOpen = site.intakeChat === "open";
  const editableTimeline = site.code === "KR" ? <CaseTimeline key={c.id} c={c} generated={intake?.timeline ?? []} onOpenChat={onOpenChat} onOpenDocument={onOpenDocument} /> : null;

  if (!intake) {
    if (editableTimeline && error) return <div className="min-h-0 flex-1 overflow-y-auto p-4">{editableTimeline}{error && <p role="alert">{t("Couldn't load your overview.")}</p>}</div>;
    return error ? <div className="p-5 text-[15px] text-ink-2">{t("Couldn't load your overview.")}</div> : null;
  }

  const { summary, caseDraft, timeline, facts, people, goals, questions, stillNeeded, doubleCheck, deadlines, empties: allEmpties } = buildSections(
    intake,
    !!running,
    { onOpenChat, onOpenDocument, documents: new Map(c.documents.map((doc) => [doc.id, doc])) },
    t,
    true,
  );

  const empties = editableTimeline ? allEmpties.filter(section => section.title !== t("Timeline")) : allEmpties;
  return (
    <ScreenScroller>
      <div className="flex w-full flex-col gap-4 px-4 pb-[max(32px,env(safe-area-inset-bottom))] pt-4">
        <h2 className="sr-only">{t("Overview")}</h2>

        <ReadinessBanner c={c} intake={intake} updatePending={updatePending} onUpdate={onUpdate} onContinue={onOpenChat} />
        {updateError && <ErrorBox message={updateError} />}

        {aiOpen ? (
          <>
            {/* The lawyer the client chose first is their next step, so it leads. */}
            <ChosenLawyerCard caseId={c.id} fullWidth onOpenChat={onOpenChat} onOpenLawyer={onOpenLawyer} />
            {stillNeeded}
            {deadlines}
            {doubleCheck}
            {summary}
            {caseDraft}
            {editableTimeline ?? timeline}
            {facts}
            {people}
            {goals}
            {questions}
            {empties.length > 0 && <NothingYet sections={empties} />}
            <CaseDetails c={c} defaultOpen={!intake.generatedAt && intake.status !== "RUNNING"} />
            <GetLawyerCard caseId={c.id} />
            <InviteOwnLawyerCard caseId={c.id} />
            <DownloadSummaryButton c={c} size="lg" />
            <p className="text-[12.5px] leading-[1.5] text-ink-2">
              {t("This is what we've gathered from you so far, to help a lawyer get up to speed quickly. It isn't legal advice.")}
            </p>
          </>
        ) : (
          <>
            <ChosenLawyerCard caseId={c.id} fullWidth onOpenLawyer={onOpenLawyer} />
            <CaseDetails c={c} defaultOpen />
            <p className="text-[12.5px] leading-[1.5] text-ink-2">{t("This is what you've told us about your case so far. It isn't legal advice.")}</p>
          </>
        )}
      </div>
    </ScreenScroller>
  );
}
