"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ErrorBox } from "@/components/ui/banner";
import { inputClass, TextInput, WizardLabel } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { AreaField, BudgetField, IntakeNotesField, OthersField, RegionField, SideField } from "@/components/wizard/steps";
import { budgetFromDraft, draftFromBudget, ownAmountError, type BudgetDraft } from "@/lib/cases/budget";
import { composeNotes, parseNotes } from "@/lib/cases/notes";
import { useUpdateCaseMutation } from "@/lib/cases/queries";
import { useOpenLawyerRequestQuery } from "@/lib/lawyer-requests/api";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/cn";
import { useSite } from "@/components/site/site-provider";
import { caseRegion, regionFields, type Case, type CaseRegion, type OtherParty, type Side } from "@/lib/types";
import { useT } from "@/components/site/language-provider";

/** Once a lawyer holds the request their conflict check and quote rest on these, so the API fixes
 * the type of issue, the part of the UK and the people (409 CASE_LOCKED_BY_REQUEST). */
const LAWYER_HOLDS = ["CLAIMED", "QUOTED", "CONFIRMED", "ENGAGED"];

let nextId = 0;
const newId = () => `edit-${Date.now()}-${nextId++}`;

/** The case's details, editable. Mounted only while open, so it starts from the case as it is. */
export function EditCaseModal({ c, onClose }: { c: Case; onClose: () => void }) {
  const update = useUpdateCaseMutation(c.id);
  const { data: openRequest } = useOpenLawyerRequestQuery(c.id);
  const locked = !!openRequest && LAWYER_HOLDS.includes(openRequest.status);
  const notes = parseNotes(c.notes);

  const [title, setTitle] = useState(c.title);
  // What the form opened with: it can be the AI's title in the app's language, which isn't the client's to save.
  const [openedTitle] = useState(c.title);
  const [areas, setAreas] = useState<string[]>(c.areas.map((a) => a.code));
  // Starts unset when nobody has said where the case is: saving then leaves it unset (#973). An older
  // case marked outside the UK also starts unset, and must pick one of the three before it's saved:
  // "outside the UK" isn't offered any more.
  const [region, setRegion] = useState<CaseRegion | "">(caseRegion(c));
  const markedOutsideUk = !c.ukJurisdiction && !!c.outsideUk;
  const [regionErr, setRegionErr] = useState(false);
  // Which part of the UK is asked on the UK site only.
  const { regionQuestion, clientRequests, placeExample } = useSite();
  const t = useT();
  const [where, setWhere] = useState(c.where);
  const [side, setSide] = useState<Side>(c.side ?? "");
  const [others, setOthers] = useState<OtherParty[]>(c.others);
  const [happened, setHappened] = useState(notes.happened);
  const [wants, setWants] = useState(notes.wants);
  const [budget, setBudget] = useState<BudgetDraft>(draftFromBudget(c.budget));
  const [titleErr, setTitleErr] = useState(false);
  const [areasErr, setAreasErr] = useState(false);
  const [budgetErr, setBudgetErr] = useState(false);
  const [error, setError] = useState("");

  const save = () => {
    const regionMissing = regionQuestion && markedOutsideUk && !region;
    if (!title.trim() || areas.length === 0 || ownAmountError(budget) || regionMissing) {
      setTitleErr(!title.trim());
      setAreasErr(areas.length === 0);
      setBudgetErr(!!ownAmountError(budget));
      setRegionErr(regionMissing);
      return;
    }
    setError("");
    update.mutate(
      {
        ...(title.trim() !== openedTitle ? { title: title.trim() } : {}),
        areas,
        ...(region ? regionFields(region) : {}),
        where: where.trim(),
        side: side || null,
        others: others.filter((o) => o.name.trim()).map(({ name, role }) => ({ name: name.trim(), role })),
        notes: composeNotes({ happened, wants }),
        budget: budgetFromDraft(budget),
      },
      {
        onSuccess: () => {
          toast.success(t("Case details saved."));
          onClose();
        },
        onError: (err) => setError(err instanceof Error ? err.message : t("Couldn't save your changes. Try again.")),
      },
    );
  };

  return (
    <Modal open onClose={onClose} locked={update.isPending} title={t("Edit case details")} subtitle={t("Changes apply to what the AI and any lawyer see from now on.")}>
      {locked && (
        <div className="rounded-input border border-line bg-subtle px-4 py-3 text-[13px] leading-[1.5] text-ink-2">
          {t("A lawyer is working on your request, so the type of issue, the part of the UK and the people involved can't change now.")}
        </div>
      )}
      <div className="flex flex-col gap-2">
        <WizardLabel htmlFor="edit-title">{t("Case title *")}</WizardLabel>
        <input
          id="edit-title"
          value={title}
          maxLength={150}
          aria-invalid={titleErr}
          onChange={(e) => {
            setTitle(e.target.value);
            setTitleErr(false);
          }}
          className={cn(inputClass, "font-display text-[17px]", titleErr && "border-error-field")}
        />
        {titleErr && <div className="text-xs text-error">{t("Please give your case a title.")}</div>}
      </div>
      <AreaField
        value={areas}
        onChange={(codes) => {
          setAreas(codes);
          setAreasErr(false);
        }}
        held={c.areas}
        error={areasErr}
        disabled={locked}
      />
      {regionQuestion && (
        <RegionField
          value={region}
          onChange={(r) => {
            setRegion(r);
            setRegionErr(false);
          }}
          error={regionErr}
          disabled={locked}
          hint={
            markedOutsideUk
              ? "This case was marked outside the UK, which we no longer offer. Pick the part of the UK it's in."
              : "The law is different in each, so this decides the rules we use and, later, the right lawyer."
          }
        />
      )}
      <div className="flex flex-col gap-2">
        <WizardLabel htmlFor="edit-where">{t("Town or city")}</WizardLabel>
        <TextInput id="edit-where" value={where} placeholder={t("e.g. {place}", { place: t(placeExample) })} onChange={(e) => setWhere(e.target.value)} />
      </div>
      <SideField value={side} onChange={setSide} />
      <OthersField
        others={others}
        disabled={locked}
        onAdd={() => setOthers((o) => [...o, { id: newId(), name: "", role: "Opposing party" }])}
        onUpdate={(id, patch) => setOthers((o) => o.map((p) => (p.id === id ? { ...p, ...patch } : p)))}
        onRemove={(id) => setOthers((o) => o.filter((p) => p.id !== id))}
      />
      <IntakeNotesField
        happened={happened}
        wants={wants}
        onChange={(p) => {
          if (p.happened !== undefined) setHappened(p.happened);
          if (p.wants !== undefined) setWants(p.wants);
        }}
      />
      {/* Not fixed by a lawyer's hold: the client can change it until they hire. Only where lawyers
          take requests: a budget is for them. */}
      {clientRequests === "open" && (
        <BudgetField
          value={budget}
          onChange={(p) => {
            setBudget((b) => ({ ...b, ...p }));
            setBudgetErr(false);
          }}
          error={budgetErr}
        />
      )}
      {error && <ErrorBox message={error} />}
      <div className="flex justify-end gap-2.5">
        <Button variant="outline" onClick={onClose} disabled={update.isPending}>
          {t("Cancel")}
        </Button>
        <Button onClick={save} disabled={update.isPending}>
          {update.isPending ? t("Saving…") : t("Save changes")}
        </Button>
      </div>
    </Modal>
  );
}
