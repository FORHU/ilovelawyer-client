"use client";

import { Button } from "@/components/ui/button";
import { useDevice } from "@/components/device/device-provider";
import { cn } from "@/lib/cn";
import { useCaseQuery } from "@/lib/cases/queries";
import { lawyerKind, useLawyerReadinessQuery } from "@/lib/cases/readiness";
import { firstName } from "@/lib/format";
import { useLawyerRequestForm } from "@/lib/lawyer-requests/api";
import { chosenLawyerFit } from "@/lib/lawyers/chosen-lawyer";
import { useCaseLawyer, useDropChosenLawyer } from "@/lib/lawyers/use-chosen-lawyer";
import { areasLabel } from "@/lib/types";

import { useT } from "@/components/site/language-provider";
import { useSite } from "@/components/site/site-provider";

/**
 * Under the chat, after the AI's latest answer: suggests a lawyer once the case has what a lawyer
 * needs (checked by the API, see lib/cases/readiness.ts). Shows no checklist while criteria are
 * still unmet — intake itself asks for whatever's missing, one question at a time; this is not a
 * second, parallel way to answer it, and showing a checklist here duplicated and sometimes
 * contradicted the AI's own question (a criterion could read "met" from a field CW set outside the
 * conversation, while the AI was still asking about it). With the check switched off on the API,
 * offers a lawyer unconditionally, as before. With a lawyer chosen first (Find a lawyer,
 * lib/lawyers/chosen-lawyer.ts), it offers that lawyer by name, or says why they don't take this
 * case and offers a match instead; while the case isn't ready yet, it only says who it will go to.
 *
 * On a phone the card is full width with a full-width button under its text; on desktop it lines
 * up with the AI's text, past the avatar, with the button beside it.
 */
export function LawyerSuggestion({ caseId, latestAnswerId }: { caseId: string; latestAnswerId: string }) {
  const t = useT();
  const { regionQuestion } = useSite();
  const mobile = useDevice() === "mobile";
  const openForm = () => useLawyerRequestForm.getState().openFor(caseId);
  const { data: r } = useLawyerReadinessQuery(caseId, latestAnswerId);
  const { data: theCase } = useCaseQuery(caseId);
  const chosen = useCaseLawyer(caseId);
  const chosenName = chosen ? (firstName(chosen.name) ?? chosen.name) : null;
  const { pickAnother, matchMe, dropping } = useDropChosenLawyer(caseId);

  // Desktop lines up with the AI's text; on a phone everything is full width.
  const indent = mobile ? "" : "ml-[38px]";
  const card = cn(
    "rounded-card border border-line bg-subtle",
    mobile ? "flex flex-col gap-3 p-4" : `${indent} flex flex-wrap items-center gap-4 px-[18px] py-4`,
  );
  const action = (
    <Button size={mobile ? "lg" : "sm"} className={mobile ? "w-full" : undefined} onClick={openForm}>
      {t("Get a lawyer")}
    </Button>
  );

  // Until the case is loaded, nobody can say no lawyer was chosen for it.
  if (!r || r.unavailable || chosen === undefined) return null;

  // The case is ready (or the check is off) and the client chose a lawyer first: them by name if
  // they take it, else why not. Until the case's area is known, it's offered and the API checks.
  if (chosen && chosenName && !r.blockedBy && (!r.enabled || r.ready)) {
    const fit = theCase ? chosenLawyerFit(chosen, theCase) : "unknown";
    if (fit === "mismatch" && theCase) {
      return (
        <div className={card}>
          <div className={mobile ? undefined : "min-w-[200px] flex-1"}>
            <div className="text-sm font-semibold">{t("{name} doesn't take cases like this one", { name: chosenName })}</div>
            <div className="text-[13px] leading-[1.45] text-ink-2">
              {/* The UK's parts of the UK only on the UK: another site's lawyers take its whole country. */}
              {regionQuestion
                ? t("Your case is about {area} in {place}, which {name} doesn't handle. We can match you with verified lawyers who do, or you can pick someone else.", {
                    area: areasLabel(theCase.areas) || t("this type of issue"),
                    place: theCase.ukJurisdiction ?? "",
                    name: chosenName,
                  })
                : t("Your case is about {area}, which {name} doesn't handle. We can match you with verified lawyers who do, or you can pick someone else.", {
                    area: areasLabel(theCase.areas) || t("this type of issue"),
                    name: chosenName,
                  })}
            </div>
          </div>
          <div className={cn("flex gap-2", mobile && "flex-col")}>
            <Button size={mobile ? "lg" : "sm"} className={mobile ? "w-full" : undefined} disabled={dropping} onClick={() => matchMe(openForm)}>
              {t("Let us match me")}
            </Button>
            <Button variant="soft" size={mobile ? "lg" : "sm"} className={mobile ? "w-full" : undefined} disabled={dropping} onClick={pickAnother}>
              {t("Pick another lawyer")}
            </Button>
          </div>
        </div>
      );
    }
    return (
      <div className={card}>
        <div className={mobile ? undefined : "min-w-[200px] flex-1"}>
          <div className="text-sm font-semibold">{t("Your case is ready for {name}", { name: chosenName })}</div>
          <div className="text-[13px] leading-[1.45] text-ink-2">
            {t("Only {name} sees it at first. If they can't take it up within 24 hours, it goes to other verified lawyers who match.", { name: chosenName })}
          </div>
        </div>
        <div className={cn("flex gap-2", mobile && "flex-col")}>
          <Button
            size={mobile ? "lg" : "sm"}
            className={mobile ? "w-full" : undefined}
            onClick={() => useLawyerRequestForm.getState().openFor(caseId, { id: chosen.id, name: chosen.name })}
          >
            {t("Request {name}", { name: chosenName })}
          </Button>
          {/* No match on offer beside a lawyer the client chose: another lawyer, or this one. */}
          <Button variant="soft" size={mobile ? "lg" : "sm"} className={mobile ? "w-full" : undefined} disabled={dropping} onClick={pickAnother}>
            {t("Choose someone else")}
          </Button>
        </div>
      </div>
    );
  }

  if (!r.enabled) {
    return (
      <div className={card}>
        <div className={mobile ? undefined : "min-w-[200px] flex-1"}>
          <div className="text-sm font-semibold">{t("Want a lawyer to look at this case?")}</div>
          <div className="text-[13px] leading-[1.45] text-ink-2">{t("A verified lawyer reviews this case and your chat. Included with your case.")}</div>
        </div>
        {action}
      </div>
    );
  }

  if (r.blockedBy) {
    return (
      <div className={cn(indent, "text-[13px] leading-[1.45] text-ink-2")}>
        {r.blockedBy === "OUTSIDE_UK"
          ? t("Lawyers are only available for cases in the UK for now. You can keep asking the AI about it.")
          : t("We can't connect personal injury cases with a lawyer yet. You can keep asking the AI about it.")}
      </div>
    );
  }

  if (r.ready) {
    return (
      <div className={card}>
        <div className={mobile ? undefined : "min-w-[200px] flex-1"}>
          <div className="text-sm font-semibold">{t("Your case has what a lawyer needs")}</div>
          <div className="text-[13px] leading-[1.45] text-ink-2">
            {t("We'd look for {who}. A verified lawyer reviews this case and your chat.", { who: lawyerKind(r) })}
          </div>
        </div>
        {action}
      </div>
    );
  }

  // Still incomplete: intake itself asks for what's missing. A chosen lawyer is only named.
  if (!chosenName) return null;
  return <div className={cn(indent, "text-[13px] text-ink-2")}>{t("Then we'll offer to send it to {name}.", { name: chosenName })}</div>;
}
