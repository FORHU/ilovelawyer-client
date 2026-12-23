"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Check, Circle, TriangleAlert } from "lucide-react";
import { NOT_AVAILABLE_TEXT } from "@/components/case/get-lawyer-action";
import type { T } from "@/lib/i18n/translate";
import { useT } from "@/components/site/language-provider";
import { useSite } from "@/components/site/site-provider";
import { Button } from "@/components/ui/button";
import { AsideCard, SectionCard, SectionSkeleton } from "@/components/case/overview/overview-section";
import { SourceBadge } from "@/components/case/overview/source-badge";
import { cn } from "@/lib/cn";
import { withoutNearDuplicates } from "@/lib/cases/dedupe-intake";
import { withoutDuplicateEntities } from "@/lib/cases/entity-names";
import { deadlineStatus, urgentFirst } from "@/lib/cases/overview-urgency";
import { useCaseQuery } from "@/lib/cases/queries";
import { firstName, formatDay, formatEventDate } from "@/lib/format";
import { useEligibilityQuery, useLawyerRequestForm, useOpenLawyerRequestQuery } from "@/lib/lawyer-requests/api";
import { pickAnotherLawyer, useChosenLawyer } from "@/lib/lawyers/chosen-lawyer";
import { useChosenLawyerCard } from "@/lib/lawyers/use-chosen-lawyer-card";
import { isInvitePending, useCaseLawyerInviteQuery } from "@/lib/cases/lawyer-invites/api";
import { areasLabel, type CaseIntake, type CaseDocument, type IntakeFormFields, type IntakeItem } from "@/lib/types";
import { shownText } from "@/lib/cases/case-file";
import { useQuestionsUnderway } from "@/lib/cases/questions";
import { ChooseLawyerLink } from "@/components/lawyers/choose-lawyer-link";

export type SourceProps = { documents: ReadonlyMap<string, CaseDocument>; onOpenChat: () => void; onOpenDocument: (id: string) => void };

/** A section with nothing to show yet: its title, and what will appear there. */
export interface EmptySection {
  title: string;
  empty: ReactNode;
}

/** On a phone, a long list shows this many items and a "Show more" for the rest. */
const COMPACT_LIST_LIMIT = 5;

/** The Overview's cards, built once for both layouts. One job writes the whole intake, so every
 * section is empty/running together until there's something to show, then has content for good (a
 * later STALE keeps showing the last good content, with the banner above saying it's out of date —
 * never blanked out just because it's stale). A section with content is drawn as a card; one
 * without is a skeleton while the job runs, and otherwise folded into "Nothing here yet" so the page
 * isn't a stack of empty cards. `compact` is the phone: dates that are coming up come first, and a
 * long timeline or fact list folds. */
export function buildSections(rawIntake: CaseIntake, running: boolean, sourceProps: SourceProps, t: T, compact = false) {
  const { onOpenChat } = sourceProps;
  // The AI sometimes words one fact twice; show it once, with every source on the one row.
  // The same company can arrive under two spellings ("X" from the chat, "X Co., Ltd." from the
  // contract); show it once, with its roles and sources together.
  const intake = withoutDuplicateEntities(withoutNearDuplicates(rawIntake));
  const empties: EmptySection[] = [];
  const section = (title: string, has: boolean, empty: ReactNode, card: () => ReactNode): ReactNode => {
    if (has) return card();
    if (running) return <SectionSkeleton key={title} title={title} />;
    empties.push({ title, empty });
    return null;
  };

  const summary = section(
    t("Summary"),
    !!intake.summary,
    t("Once you've told us a bit about your case, you'll get a short AI summary of it here."),
    () => (
      <SectionCard
        title={t("Summary")}
        aside={<span className="rounded-full bg-chip px-2 py-0.5 text-[11px] text-ink-2">{t("AI-written · check it against what you said")}</span>}
      >
        <p className="font-display text-[19px] leading-[1.5] tracking-[-0.01em] text-balance">{intake.summary}</p>
      </SectionCard>
    ),
  );

  const caseDraft = section(
    t("Case draft"),
    true,
    null,
    () => <SectionCard title={t("Case draft")}>{caseDraftRows(intake.formFields, t)}</SectionCard>,
  );

  const timelineItems = intake.timeline.map((item, i) => (
    <li key={`${item.id}-${i}`} className="grid gap-x-4 gap-y-0.5 sm:grid-cols-[96px_minmax(0,1fr)]">
      <span className="text-[12.5px] text-ink-2">{item.date ? formatEventDate(item.date, item.datePrecision) : ""}</span>
      <div className="flex min-w-0 flex-col gap-0.5">
        <span>{item.text}</span>
        <SourceBadge sources={item.sources} {...sourceProps} />
      </div>
    </li>
  ));
  const timeline = section(
    t("Timeline"),
    intake.timeline.length > 0,
    t("As you tell us what happened and when, we'll put together a timeline here."),
    () => (
      <SectionCard title={t("Timeline")} className="gap-3.5">
        <ol className="flex flex-col gap-4 border-l border-line pl-[18px]">
          {compact ? <ShowMore items={timelineItems} showMore={(n) => t("Show {n} more events", { n })} /> : timelineItems}
        </ol>
        <span className="text-[11.5px] text-ink-2">{t("Dates show only as precisely as they were given — a month you mentioned stays a month.")}</span>
      </SectionCard>
    ),
  );

  const factItems = intake.facts.map((f, i) => (
    <li key={`${f.id}-${i}`} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line py-[11px] last:border-b-0">
      <span className="min-w-0 flex-[1_1_320px]">{f.text}</span>
      <SourceBadge sources={f.sources} {...sourceProps} />
    </li>
  ));
  const facts = section(
    t("Key facts"),
    intake.facts.length > 0,
    t("Important facts you mention or that come up in your documents will be collected here."),
    () => (
      <SectionCard title={t("Key facts")}>
        <ul className="flex flex-col">{compact ? <ShowMore items={factItems} showMore={(n) => t("Show {n} more facts", { n })} /> : factItems}</ul>
      </SectionCard>
    ),
  );

  const people = section(
    t("People involved"),
    intake.people.length > 0,
    t("Anyone else involved — an employer, a landlord, a witness — will show up here as you mention them."),
    () => (
      <SectionCard title={t("People involved")}>
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-2.5">
          {intake.people.map((p, i) => (
            <li key={`${p.id}-${i}`} className="flex flex-col gap-0.5 rounded-input border border-line bg-subtle px-3.5 py-3">
              <span className="font-medium">{p.name}</span>
              <span className="text-xs text-ink-2">{p.role}</span>
              <SourceBadge sources={p.sources} {...sourceProps} />
            </li>
          ))}
        </ul>
      </SectionCard>
    ),
  );

  const goals = section(
    t("Your goals and concerns"),
    intake.goals.length > 0 || intake.concerns.length > 0,
    t("Tell us what you're hoping for and what's worrying you, and we'll list it here for your lawyer."),
    () => (
      <section className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-5 rounded-card border border-line bg-surface px-5 py-[22px] md:px-6">
        {intake.goals.length > 0 && <BulletColumn title={t("What you want")} items={intake.goals} sourceProps={sourceProps} />}
        {intake.concerns.length > 0 && <BulletColumn title={t("What worries you")} items={intake.concerns} sourceProps={sourceProps} />}
      </section>
    ),
  );

  const questions = section(
    t("Questions for your lawyer"),
    intake.questionsForLawyer.length > 0,
    t("Ask the AI anything you'd like a lawyer's view on — it can't answer for them, but it will save the question here."),
    () => (
      <SectionCard title={t("Questions for your lawyer")}>
        <ul className="flex flex-col gap-2.5">
          {intake.questionsForLawyer.map((q, i) => (
            <li key={`${q.id}-${i}`} className="flex flex-col gap-0.5 rounded-input border border-dashed border-line-input px-3.5 py-3">
              <span>{q.text}</span>
              <SourceBadge sources={q.sources} {...sourceProps} />
            </li>
          ))}
        </ul>
      </SectionCard>
    ),
  );

  const stillNeeded = section(
    t("Still needed"),
    intake.missing.length > 0,
    t("Nothing obvious is missing yet."),
    () => (
      <AsideCard title={t("Still needed")}>
        <ol className="flex flex-col gap-3.5">
          {intake.missing.map((g, i) => (
            <li key={`${g.id}-${i}`} className="flex gap-2.5">
              <span aria-hidden className="flex size-[22px] shrink-0 items-center justify-center rounded-full bg-chip text-[11px] font-semibold">
                {i + 1}
              </span>
              <div className="flex min-w-0 flex-col gap-[3px]">
                <span>{g.question}</span>
                {g.why && <span className="text-[12.5px] text-ink-2">{g.why}</span>}
                <button type="button" onClick={onOpenChat} className="self-start text-left text-[12.5px] font-medium text-gold underline underline-offset-2 hover:text-gold-hover">
                  {t("Answer in the interview →")}
                </button>
              </div>
            </li>
          ))}
        </ol>
      </AsideCard>
    ),
  );

  const doubleCheck = section(
    t("Things to double-check"),
    intake.conflicts.length > 0,
    t("If something you've said doesn't match a document — or two documents disagree — we'll flag it here rather than guess which is right."),
    () => (
      <section className="flex flex-col gap-2.5 rounded-card border border-warn-line bg-warn-bg px-[18px] py-4 text-warn-ink">
        <h3 className="flex items-center gap-1.5 text-[13px] font-semibold">
          <TriangleAlert size={14} aria-hidden />
          {t("Double-check")}
        </h3>
        <ul className="flex flex-col gap-3">
          {intake.conflicts.map((cf, i) => (
            <li key={`${cf.id}-${i}`} className="flex flex-col gap-1.5">
              <span>{cf.description}</span>
              <SourceBadge sources={cf.sources} {...sourceProps} tone="warn" />
            </li>
          ))}
        </ul>
      </section>
    ),
  );

  const deadlineList = compact ? urgentFirst(intake.deadlines) : intake.deadlines;
  const deadlines = section(
    t("Deadlines you've mentioned"),
    intake.deadlines.length > 0,
    t("A deadline, hearing date or time limit you or a document mentions will show up here — exactly as stated, never worked out for you."),
    () => (
      <AsideCard title={t("Dates you've mentioned")} className="gap-2.5">
        <ul className="flex flex-col gap-2.5">
          {deadlineList.map((d, i) => (
            <Deadline key={`${d.id}-${i}`} text={d.text} date={d.date} sources={d.sources} sourceProps={sourceProps} />
          ))}
        </ul>
        <span className="text-[11.5px] text-ink-2">{t("Shown exactly as stated — never worked out for you.")}</span>
      </AsideCard>
    ),
  );

  return { summary, caseDraft, timeline, facts, people, goals, questions, stillNeeded, doubleCheck, deadlines, empties };
}

/** #157: the ticket's own "case draft" view — each named field as a row, "Not yet known" where
 * nothing's been said yet (never a guess). Timeline isn't repeated here: it already has its own
 * dedicated section above. */
function caseDraftRows(f: IntakeFormFields, t: T) {
  const joined = (items: IntakeItem[]) => items.map(shownText).join(" · ");
  const rows: { label: string; value: string }[] = [
    { label: t("Type of action"), value: f.typeOfAction.map((area) => t(area)).join(", ") },
    { label: t("Venue"), value: f.venue ?? "" },
    { label: t("Parties"), value: f.parties.map((p) => `${p.name} (${p.role})`).join(" · ") },
    { label: t("Relationship"), value: joined(f.relationship) },
    { label: t("Role & terms"), value: joined(f.roleAndTerms) },
    { label: t("Reason given"), value: joined(f.reasonGiven) },
    { label: t("Where things stand"), value: joined(f.currentStatus ?? []) },
    { label: t("Witnesses"), value: f.witnesses.map((p) => p.name).join(", ") },
    { label: t("Client wants"), value: joined(f.clientGoals) },
  ];
  return (
    <dl className="flex flex-col">
      {rows.map((r) => (
        <div key={r.label} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 border-b border-line py-[9px] last:border-b-0">
          <dt className="text-[12px] font-semibold uppercase tracking-[0.5px] text-ink-2">{r.label}</dt>
          <dd className="m-0 min-w-0 flex-1 text-right text-[13px]">{r.value || <span className="text-ink-2">{t("Not yet known")}</span>}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The first few items of a long list, and a 44px button for the rest (`showMore` words it). */
function ShowMore({ items, showMore }: { items: ReactNode[]; showMore: (n: number) => string }) {
  const t = useT();
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, COMPACT_LIST_LIMIT);
  return (
    <>
      {shown}
      {items.length > COMPACT_LIST_LIMIT && (
        <li className="list-none">
          <button
            type="button"
            onClick={() => setAll((v) => !v)}
            aria-expanded={all}
            data-no-tap
            className="min-h-11 w-full rounded-full border border-line-input text-[13px] font-medium text-ink-2 active:bg-chip"
          >
            {all ? t("Show fewer") : showMore(items.length - COMPACT_LIST_LIMIT)}
          </button>
        </li>
      )}
    </>
  );
}

function BulletColumn({ title, items, sourceProps }: { title: string; items: IntakeItem[]; sourceProps: SourceProps }) {
  return (
    <div className="flex flex-col gap-2.5">
      <h3 className="text-[10px] font-semibold uppercase tracking-[1px] text-ink-2">{title}</h3>
      <ul className="flex list-disc flex-col gap-1.5 pl-[18px]">
        {items.map((it, i) => (
          <li key={`${it.id}-${i}`}>
            {shownText(it)}
            <div>
              <SourceBadge sources={it.sources} {...sourceProps} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Deadline({ text, date, sources, sourceProps }: { text: string; date: string | null; sources: IntakeItem["sources"]; sourceProps: SourceProps }) {
  const t = useT();
  const { days, passed, urgent } = deadlineStatus(date);
  return (
    <li
      className={cn(
        "flex flex-col gap-[3px] rounded-input border px-3.5 py-3",
        urgent ? "border-error-line bg-error-bg text-error-ink" : "border-line bg-subtle",
      )}
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className={cn("font-medium", passed && "text-ink-2")}>{text}</span>
        {date && (
          <span className={cn("flex shrink-0 flex-col items-end gap-1 whitespace-nowrap text-xs", !urgent && "text-ink-2")}>
            {formatDay(date)}
            {passed && <span className="rounded-full bg-chip px-2 py-0.5 text-[11px] font-medium">{t("Passed")}</span>}
          </span>
        )}
      </div>
      {urgent && (
        <span className="text-xs font-medium">
          {days === 0
            ? t("Today — check this with a lawyer soon.")
            : days === 1
              ? t("Tomorrow — check this with a lawyer soon.")
              : t("In {n} days — check this with a lawyer soon.", { n: days ?? 0 })}
        </span>
      )}
      {passed && <span className="text-xs text-ink-2">{t("This date has passed. Mention it to your lawyer.")}</span>}
      <SourceBadge sources={sources} {...sourceProps} />
    </li>
  );
}

export function NothingYet({ sections }: { sections: EmptySection[] }) {
  const t = useT();
  return (
    <details className="rounded-card border border-dashed border-line-input px-5 py-3.5">
      <summary className="cursor-pointer text-[13px] font-medium">
        {sections.length === 1 ? t("Nothing here yet · 1 section") : t("Nothing here yet · {count} sections", { count: sections.length })}
      </summary>
      <ul className="flex flex-col gap-3 pt-3">
        {sections.map((s) => (
          <li key={s.title} className="flex flex-col gap-1">
            <span className="font-medium">{s.title}</span>
            <span className="text-[13px] text-ink-2">{s.empty}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}

/** Asking for a lawyer, from the page that has just shown what a lawyer would see. Only offered when
 * the case can have one, doesn't already — including a not-yet-redeemed own-lawyer invite, which
 * has no `ClientRequest` yet for `openRequest` to catch on its own (uses isInvitePending rather
 * than a bare `status === "PENDING"` check: the API only marks an untouched invite EXPIRED lazily,
 * so this guard would otherwise keep hiding the marketplace option long after the invite it's
 * hiding for has actually expired) — and isn't still answering its questions (the header's button
 * is offer enough until then). */
export function GetLawyerCard({ caseId }: { caseId: string }) {
  const { data: openRequest } = useOpenLawyerRequestQuery(caseId);
  const { data } = useEligibilityQuery(caseId);
  const { data: lawyerInvite } = useCaseLawyerInviteQuery(caseId);
  const site = useSite();
  const underway = useQuestionsUnderway(caseId, site.storyIntake === "open");
  // A lawyer chosen first has their own card (ChosenLawyerCard), never a match beside it.
  const chosen = useChosenLawyer((s) => !!s.byCase[caseId]);
  if (chosen || openRequest || !data?.eligible || isInvitePending(lawyerInvite)) return null;
  if (underway && site.code !== "KR") return null;
  return <ChooseLawyerLink caseId={caseId} />;
}

/** The lawyer the client chose before the case existed (Find a lawyer, lib/lawyers/chosen-lawyer.ts),
 * in place of GetLawyerCard: what the case still needs before it can go to them, then sending it
 * (through the request form and its consent), why they don't fit, or that it's with them now. A
 * request sent to one lawyer by name shows here too, whichever way it was sent. */
export function ChosenLawyerCard({
  caseId,
  fullWidth,
  onOpenChat,
  onOpenLawyer,
}: {
  caseId: string;
  fullWidth?: boolean;
  onOpenChat?: () => void;
  onOpenLawyer?: () => void;
}) {
  const t = useT();
  const router = useRouter();
  const { regionQuestion } = useSite();
  const { data: theCase } = useCaseQuery(caseId);
  const state = useChosenLawyerCard(caseId);
  if (state.kind === "none") return null;

  const name = firstName(state.lawyer.name) ?? state.lawyer.name;
  const size = fullWidth ? "lg" : "md";
  const primary = cn("!border-0", fullWidth ? "w-full" : "self-start");
  const actions = cn("mt-1 flex gap-x-4 gap-y-2", fullWidth ? "flex-col" : "flex-wrap items-center");
  const textLink = cn(
    "min-h-11 border-0 bg-transparent p-0 text-[13px] font-medium text-white underline underline-offset-4 md:min-h-0",
    fullWidth && "self-center",
  );
  const pickAnother = () => pickAnotherLawyer(caseId, router.push);
  const card = (children: ReactNode) => <section className="flex flex-col gap-2.5 rounded-card bg-primary px-5 py-[18px] text-white">{children}</section>;

  if (state.kind === "sent") {
    return card(
      <>
        <h3 className="flex items-center gap-2 font-display text-[19px]">
          <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-success-bg text-success-ink">
            <Check size={14} aria-hidden />
          </span>
          {t("Request sent to {name}", { name })}
        </h3>
        <p className="text-[13px] text-[#d4d4d4]">
          {t("Only {name} will receive this consultation request.", { name })}
        </p>
        {onOpenLawyer && (
          <Button variant="soft" size={size} className={cn("mt-1", primary)} onClick={onOpenLawyer}>
            {t("See it in the Lawyer tab")}
          </Button>
        )}
      </>,
    );
  }

  if (state.kind === "not-ready") {
    return card(
      <>
        <h3 className="font-display text-[19px]">{t("Finish your case to send it to {name}", { name })}</h3>
        {state.reason ? (
          <p className="text-[13px] text-[#d4d4d4]">{t(NOT_AVAILABLE_TEXT[state.reason])}</p>
        ) : state.missing.length > 0 ? (
          <>
            <p className="text-[13px] text-[#d4d4d4]">{t("{name} needs a little more first. Tell the AI about these in the Interview:", { name })}</p>
            <ul className="flex flex-col gap-1">
              {state.missing.map((c) => (
                <li key={c.key} className="flex items-center gap-2 text-[13px]">
                  <Circle size={11} className="shrink-0 text-[#d4d4d4]" aria-hidden />
                  {c.label}
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="text-[13px] text-[#d4d4d4]">
            {t("Tell the AI what’s going on in the Interview. Once your case has what a lawyer needs, you can send it to {name}.", { name })}
          </p>
        )}
        <div className={actions}>
          {onOpenChat && !state.reason && (
            <Button variant="soft" size={size} className={primary} onClick={onOpenChat}>
              {t("Continue in the Interview")}
            </Button>
          )}
          <button type="button" onClick={pickAnother} className={textLink}>
            {t("Choose someone else")}
          </button>
        </div>
      </>,
    );
  }

  if (state.kind === "mismatch") {
    const area = (theCase && areasLabel(theCase.areas)) || t("this type of issue");
    return card(
      <>
        <h3 className="font-display text-[19px]">{t("{name} doesn't take cases like this one", { name })}</h3>
        <p className="text-[13px] text-[#d4d4d4]">
          {/* The UK's parts of the UK only on the UK: another site's lawyers take its whole country. */}
          {regionQuestion
            ? t("Your case is about {area} in {place}, which {name} doesn't handle. Choose another lawyer from the directory.", {
                area,
                place: theCase?.ukJurisdiction ?? "",
                name,
              })
            : t("Your case is about {area}, which {name} doesn't handle. Choose another lawyer from the directory.", { area, name })}
        </p>
        <div className={actions}>
          <button type="button" onClick={pickAnother} className={textLink}>
            {t("Pick another lawyer")}
          </button>
        </div>
      </>,
    );
  }

  const { lawyer } = state;
  return card(
    <>
      <h3 className="font-display text-[19px]">{t("Your case is ready for {name}", { name })}</h3>
      <p className="text-[13px] text-[#d4d4d4]">
        {t("Only {name} will receive this consultation request.", { name })}
      </p>
      <div className={actions}>
        <Button variant="soft" size={size} className={primary} onClick={() => useLawyerRequestForm.getState().openFor(caseId, { id: lawyer.id, name: lawyer.name })}>
          {t("Send request to {name}", { name })}
        </Button>
        <button type="button" onClick={pickAnother} className={textLink}>
          {t("Choose someone else")}
        </button>
      </div>
    </>,
  );
}
