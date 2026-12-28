"use client";

import { useState, type ReactNode } from "react";
import { FileText, FolderUp, Plus, UploadCloud, X } from "lucide-react";
import { Chip } from "@/components/ui/chip";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { FilePicker } from "@/components/ui/file-picker";
import { ResidentNumberWarning } from "@/components/ui/resident-number-warning";
import { inputClass, TextArea, TextInput, WizardLabel } from "@/components/ui/input";
import { RadioCard } from "@/components/ui/radio-card";
import { Eyebrow } from "@/components/ui/misc";
import { cn } from "@/lib/cn";
import { checkFiles, describeLimits, refusedMessage, useLimitsQuery } from "@/lib/cases/limits";
import { budgetCurrency, budgetRanges, FEE_PREFERENCES, budgetFromDraft, formatBudget, ownAmountError, type BudgetDraft } from "@/lib/cases/budget";
import { krAiNoticePending } from "@/lib/consent/kr-ai";
import { useKrAiTransferNotice } from "@/lib/consent/kr-ai-query";
import { KR_HAPPENED_MAX, NOTES_FIELD_MAX } from "@/lib/cases/notes";
import { useCaseAreasQuery } from "@/lib/cases/case-areas";
import {
  PARTY_ROLES,
  UK_JURISDICTIONS,
  sideLabel,
  type CaseArea,
  type CaseRegion,
  type OtherParty,
  type PartyRole,
  type Side,
  areaName,
} from "@/lib/types";
import { useWizard } from "@/lib/wizard-store";
import { useSite } from "@/components/site/site-provider";
import { useFileDrop } from "@/lib/use-file-drop";
import { useT } from "@/components/site/language-provider";
import { msg } from "@/lib/i18n/msg";
import { FolderPicker, canPickFolders } from "@/components/ui/folder-picker";
import { folderOf, type CollectedUpload } from "@/lib/uploads/collect-entries";

function Section({
  numeral,
  title,
  sub,
  gap = 24,
  children,
}: {
  numeral: string;
  title: string;
  sub: string;
  gap?: 20 | 24;
  children: ReactNode;
}) {
  const t = useT();
  return (
    <section
      className={cn(
        "flex flex-col rounded-modal border border-line bg-surface p-5 md:p-8",
        gap === 24 ? "gap-6" : "gap-5",
      )}
    >
      <div className="flex flex-col gap-1.5">
        <Eyebrow>{numeral}</Eyebrow>
        <h2 className="font-display text-2xl font-normal tracking-[-0.02em]">{t(title)}</h2>
        <div className="text-[13px] text-ink-2">{t(sub)}</div>
      </div>
      {children}
    </section>
  );
}

// The fields below are shared by the new-case wizard (values from the wizard store) and the edit
// form on the Overview tab (values from the form's own state), so both ask the same questions the
// same way.

// The UK's three parts only: "Outside the UK" isn't offered (no lawyers outside the UK; the API
// refuses it).
const REGIONS: { value: CaseRegion; label: string }[] = UK_JURISDICTIONS.map((j) => ({ value: j, label: j }));

/**
 * The types of issue, from the list admins manage: as many as fit. `held` are the case's saved
 * areas, so one an admin has since switched off still shows: it can be dropped but not picked again.
 */
export function AreaField({
  value,
  onChange,
  held = [],
  error,
  disabled,
}: {
  value: string[];
  onChange: (codes: string[]) => void;
  held?: CaseArea[];
  error?: boolean;
  disabled?: boolean;
}) {
  const areas = useCaseAreasQuery();
  const offered = areas.data ?? [];
  const retired = held.filter((a) => !offered.some((o) => o.code === a.code));
  const byCode = new Map([...offered, ...retired].map((a) => [a.code, a]));
  // In the order picked, so a new pick lands at the end.
  const chosen = value.map((code) => byCode.get(code)).filter((a) => a !== undefined);
  const toggle = (code: string) => onChange(value.includes(code) ? value.filter((c) => c !== code) : [...value, code]);
  const t = useT();
  return (
    <div className="flex flex-col gap-2" role="group" aria-label={t("Type of issue")}>
      <WizardLabel>{t("Type of issue *")}</WizardLabel>
      {chosen.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label={t("Picked types of issue")}>
          {chosen.map((a) => {
            const isRetired = !offered.some((o) => o.code === a.code);
            return (
              <li
                key={a.code}
                className={cn("inline-flex min-h-[34px] items-center gap-1 rounded-full bg-chip pl-3.5 pr-1 text-[13px] font-medium text-ink", isRetired && "opacity-60")}
                title={isRetired ? t("No longer offered. You can keep it or remove it, but not add it back.") : undefined}
              >
                {areaName(a.name)}
                <button
                  type="button"
                  onClick={() => toggle(a.code)}
                  disabled={disabled}
                  aria-label={t("Remove {name}", { name: a.name })}
                  className="rounded-full p-1.5 text-ink-2 transition-colors hover:bg-ink/10 hover:text-ink disabled:opacity-40"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {/* Names are unique per site, so they double as cmdk's values (what the search matches). Enter
          toggles the highlighted type rather than submitting the form. */}
      <Command className={cn((error || areas.isError) && "border-error-field")}>
        <CommandInput placeholder={t("Search types of issue")} disabled={disabled || !areas.data} />
        <CommandList className="max-h-60" aria-label={t("Types of issue")}>
          {areas.isLoading && <div className="py-6 text-center text-[13px] text-muted">{t("Loading…")}</div>}
          {areas.data && <CommandEmpty>{t("No type of issue matches that. Try another word, or pick Other.")}</CommandEmpty>}
          {offered.map((a) => {
            const picked = value.includes(a.code);
            return (
              <CommandItem key={a.code} value={a.name} data-checked={picked} aria-checked={picked} disabled={disabled} onSelect={() => toggle(a.code)}>
                {areaName(a.name)}
              </CommandItem>
            );
          })}
        </CommandList>
      </Command>
      <div className={cn("text-xs", error || areas.isError ? "text-error" : "text-muted")}>
        {areas.isError
          ? t("Couldn't load the types of issue. Refresh to try again.")
          : error
            ? t("Please choose at least one type of issue.")
            : t("Pick every one that fits. We'll use them to find the right lawyer.")}
      </div>
    </div>
  );
}

export function RegionField({
  value,
  onChange,
  error,
  hint = "The law is different in each, so this decides the rules we use and, later, the right lawyer.",
  disabled,
}: {
  value: CaseRegion | "";
  onChange: (r: CaseRegion) => void;
  error?: boolean;
  hint?: string;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-col gap-2" role="radiogroup" aria-label="Which part of the UK?">
      <WizardLabel>Which part of the UK? *</WizardLabel>
      <div className="flex flex-wrap gap-1.5">
        {REGIONS.map((r) => (
          <Chip key={r.value} selected={value === r.value} disabled={disabled} onClick={() => onChange(r.value)}>
            {r.label}
          </Chip>
        ))}
      </div>
      <div className={cn("text-xs", error ? "text-error" : "text-muted")}>
        {error ? "Please choose where this happened." : hint}
      </div>
    </div>
  );
}

const SIDES: { value: Side; title: string; desc: string }[] = [
  { value: "CLAIMANT", title: msg("I'm bringing the complaint"), desc: msg("I'm raising an issue or making a claim.") },
  { value: "RESPONDENT", title: msg("I'm responding to one"), desc: msg("Someone raised an issue or claim against me.") },
  { value: "", title: msg("Not sure yet"), desc: msg("You can set this later.") },
];

export function SideField({ value, onChange }: { value: Side; onChange: (s: Side) => void }) {
  const t = useT();
  return (
    <div className="flex flex-col gap-2.5" role="radiogroup" aria-label={t("Which side are you on?")}>
      <WizardLabel>{t("Which side are you on?")}</WizardLabel>
      {SIDES.map((o) => (
        <RadioCard
          key={o.title}
          selected={value === o.value}
          onSelect={() => onChange(o.value)}
          title={t(o.title)}
          description={t(o.desc)}
        />
      ))}
      <div className="text-xs text-muted">{t("Answers are written from your side. You can change this later.")}</div>
    </div>
  );
}

export function OthersField({
  others,
  onAdd,
  onUpdate,
  onRemove,
  disabled,
}: {
  others: OtherParty[];
  onAdd: () => void;
  onUpdate: (id: string, patch: Partial<Pick<OtherParty, "name" | "role">>) => void;
  onRemove: (id: string) => void;
  disabled?: boolean;
}) {
  const t = useT();
  return (
    <div className="flex flex-col gap-3">
      <WizardLabel>{t("Other people or companies")}</WizardLabel>
      {others.map((o, i) => (
        <div key={o.id} className="flex flex-col gap-2.5 rounded-input border border-line bg-subtle p-[14px]">
          <div className="flex gap-2">
            <TextInput
              aria-label={t("Other party {n} name", { n: i + 1 })}
              value={o.name}
              disabled={disabled}
              placeholder={t("Full name or company")}
              onChange={(e) => onUpdate(o.id, { name: e.target.value })}
            />
            <button
              type="button"
              aria-label={t("Remove")}
              disabled={disabled}
              onClick={() => onRemove(o.id)}
              className="flex size-12 shrink-0 items-center justify-center rounded-input border border-line bg-surface text-muted disabled:opacity-40"
            >
              <X size={18} />
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {PARTY_ROLES.map((r: PartyRole) => (
              <Chip key={r} small selected={o.role === r} disabled={disabled} onClick={() => onUpdate(o.id, { role: r })}>
                {t(r)}
              </Chip>
            ))}
          </div>
        </div>
      ))}
      <button
        type="button"
        onClick={onAdd}
        disabled={disabled}
        className="flex min-h-10 items-center gap-2 self-start rounded-full border border-dashed border-line-input px-4 text-[11px] font-semibold uppercase tracking-[1px] text-ink-2 disabled:opacity-40"
      >
        <Plus size={14} />
        {t("Add person or company")}
      </button>
    </div>
  );
}

/** The two questions that go to the case's notes: what happened (not required, but the most useful
 * thing on the form, so not marked optional) and what the client wants. */
export function IntakeNotesField({
  happened,
  wants,
  onChange,
}: {
  happened: string;
  wants: string;
  onChange: (patch: { happened?: string; wants?: string }) => void;
}) {
  const t = useT();
  const site = useSite();
  const notice = useKrAiTransferNotice(site.code === "KR");
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <WizardLabel htmlFor="case-happened">{t("What happened, and roughly when?")}</WizardLabel>
        <p className="text-[13px] text-ink-2">{t("The more you tell us, the better we can help.")}</p>
        <TextArea
          id="case-happened"
          rows={4}
          maxLength={site.code === "KR" ? KR_HAPPENED_MAX : NOTES_FIELD_MAX}
          value={happened}
          placeholder={t("e.g. My employer ended my contract by text on 3 October, with no notice.")}
          onChange={(e) => onChange({ happened: e.target.value })}
        />
      </div>
      <div className="flex flex-col gap-2">
        <WizardLabel htmlFor="case-wants">{t("What do you want to come of it? (optional)")}</WizardLabel>
        <TextArea
          id="case-wants"
          rows={3}
          maxLength={NOTES_FIELD_MAX}
          value={wants}
          placeholder={t("e.g. My job back, or compensation for the notice I should have had.")}
          onChange={(e) => onChange({ wants: e.target.value })}
        />
        {!krAiNoticePending(site.code, notice.data) && (
          <div className="text-xs text-muted">
            {t("The more you say here, the less the AI has to ask you. You can add to this later.")}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * What the client can spend on a lawyer: a range, their own amount, or Not sure, and the kind of
 * fee they'd rather be quoted. All optional. `error`: they chose their own amount but what's typed
 * isn't one.
 */
export function BudgetField({ value, onChange, error }: { value: BudgetDraft; onChange: (patch: Partial<BudgetDraft>) => void; error?: boolean }) {
  const ownError = error ? ownAmountError(value) : null;
  const t = useT();
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2" role="radiogroup" aria-label={t("What can you spend on a lawyer?")}>
        <WizardLabel>{t("What can you spend on a lawyer?")}</WizardLabel>
        <div className="flex flex-wrap gap-1.5">
          {budgetRanges().map((r) => (
            <Chip key={r.value} selected={value.choice === r.value} onClick={() => onChange({ choice: r.value })}>
              {r.label}
            </Chip>
          ))}
          <Chip selected={value.choice === "OWN"} onClick={() => onChange({ choice: "OWN" })}>
            {t("Set my own amount")}
          </Chip>
          <Chip selected={value.choice === ""} onClick={() => onChange({ choice: "", own: "" })}>
            {t("Not sure")}
          </Chip>
        </div>
        {value.choice === "OWN" && (
          <div className="flex flex-col gap-1.5 pt-1">
            <div className="relative max-w-[220px]">
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[15px] text-muted" aria-hidden="true">
                {budgetCurrency() === "KRW" ? "₩" : "£"}
              </span>
              <TextInput
                aria-label={budgetCurrency() === "KRW" ? t("Your budget in won") : "Your budget in pounds"}
                inputMode="decimal"
                autoFocus
                value={value.own}
                placeholder={budgetCurrency() === "KRW" ? "1,500,000" : "1,200"}
                aria-invalid={!!ownError}
                aria-describedby={ownError ? "budget-own-err" : undefined}
                onChange={(e) => onChange({ own: e.target.value })}
                className={cn("pl-8", ownError && "border-error-field")}
              />
            </div>
            {ownError && (
              <div id="budget-own-err" className="text-xs text-error">
                {ownError}
              </div>
            )}
          </div>
        )}
        <div className="text-xs text-muted">{t("Your chosen lawyer can discuss what fits your budget. You can change it later.")}</div>
      </div>
      <div className="flex flex-col gap-2" role="radiogroup" aria-label={t("Which kind of fee would you prefer?")}>
        <WizardLabel>{t("Which kind of fee would you prefer?")}</WizardLabel>
        <div className="flex flex-wrap gap-1.5">
          {FEE_PREFERENCES.map((f) => (
            <Chip key={f.label} selected={value.fee === f.value} onClick={() => onChange({ fee: f.value })}>
              {t(f.label)}
            </Chip>
          ))}
        </div>
        <div className="text-xs text-muted">{t("A fixed fee covers the whole piece of work. A first consultation is a paid first meeting to talk it through.")}</div>
      </div>
    </div>
  );
}

export function StepDetails() {
  const { title, region, where, areas, happened, wants, titleErr, regionErr, areasErr, set } = useWizard();
  const { regionQuestion, placeExample } = useSite();
  const t = useT();
  return (
    <Section
      numeral="I"
      title={msg("What's your case about?")}
      sub={msg("Give it a short name so you can find it later.")}
    >
      <div className="flex flex-col gap-2">
        <WizardLabel htmlFor="case-title">{t("Case title *")}</WizardLabel>
        <input
          id="case-title"
          value={title}
          maxLength={150}
          placeholder={t("e.g. Fired without notice from my job")}
          aria-invalid={titleErr}
          aria-describedby={titleErr ? "case-title-err" : undefined}
          onChange={(e) => set({ title: e.target.value })}
          className={cn(
            inputClass,
            "font-display text-[17px]",
            titleErr && "border-error-field",
          )}
        />
        <div className="flex justify-between text-xs text-muted">
          <span id="case-title-err" className="text-error">
            {titleErr ? t("Please give your case a title.") : ""}
          </span>
          <span>{title.length}/150</span>
        </div>
      </div>
      <AreaField value={areas} onChange={(codes) => set({ areas: codes })} error={areasErr} />
      {regionQuestion && <RegionField value={region} onChange={(r) => set({ region: r })} error={regionErr} />}
      <div className="flex flex-col gap-2">
        <WizardLabel htmlFor="case-where">{t("Town or city")}</WizardLabel>
        <TextInput
          id="case-where"
          value={where}
          placeholder={t("e.g. {place}", { place: t(placeExample) })}
          onChange={(e) => set({ where: e.target.value })}
        />
      </div>
      <div className="border-t border-line pt-5">
        <IntakeNotesField happened={happened} wants={wants} onChange={set} />
      </div>
    </Section>
  );
}

export function StepPeople() {
  const { side, others, set, addOther, updateOther, removeOther } = useWizard();
  return (
    <Section
      numeral="II"
      title={msg("Who is involved?")}
      sub={msg("Tell us your side, and who else is part of this.")}
    >
      <SideField value={side} onChange={(s) => set({ side: s })} />
      <div className="border-t border-line pt-5">
        <OthersField others={others} onAdd={addOther} onUpdate={updateOther} onRemove={removeOther} />
      </div>
    </Section>
  );
}

export function StepBudget() {
  const { budget, budgetErr, setBudget } = useWizard();
  const lawyersOpen = useSite().clientRequests === "open";
  const t = useT();
  return (
    <Section numeral="III" title={msg("Your budget")} sub={msg("Optional. Share what you can spend with your chosen lawyer.")}>
      {lawyersOpen ? (
        <BudgetField value={budget} onChange={setBudget} error={budgetErr} />
      ) : (
        <p className="text-[13px] leading-[1.6] text-ink-2">{t("Lawyers aren't available on this site yet. You can add a budget when they are.")}</p>
      )}
    </Section>
  );
}

/** The documents step's picking and checking, shared by its desktop and mobile views. */
export function useWizardFiles() {
  const { files, addFiles, removeFile } = useWizard();
  const { data: limits } = useLimitsQuery();
  const [refused, setRefused] = useState<string[]>([]);

  // Files the file dialog would have filtered out can still arrive by drag and drop.
  const add = (picked: File[]) => {
    const { accepted, refused: turnedAway } = checkFiles(picked, limits);
    setRefused(turnedAway);
    if (accepted.length) addFiles(accepted);
  };
  // A whole folder: its files are added with their folder paths (folderOf), and uploadAll makes the
  // same tree in the case once it's created.
  const addFolder = (collected: CollectedUpload) => add(collected.files.map((f) => f.file));
  return { files, removeFile, limits, rejected: refused.map((name) => refusedMessage(name, limits)), add, addFolder };
}

export function StepDocuments() {
  const { title, side, others, budget } = useWizard();
  const kr = useSite().code === "KR";
  const { files, removeFile, limits, rejected, add, addFolder } = useWizardFiles();
  const named = others.map((o) => o.name.trim()).filter(Boolean);
  const { dragging, dragProps } = useFileDrop(add, false, (collecting) => void collecting.then(addFolder));
  const [folderPicking] = useState(canPickFolders);
  const t = useT();

  return (
    <Section
      numeral={kr ? "III" : "IV"}
      title={msg("Add your documents")}
      sub={kr ? msg("You can attach supporting documents or leave this step empty.") : msg("Contracts, messages, notices, receipts. The AI reads them to answer your questions. Optional.")}
      gap={20}
    >
      <div className="flex flex-col gap-2 rounded-input border border-line bg-subtle px-4 py-[14px] text-[13px]">
        <div className="flex justify-between gap-3">
          <span className="text-muted">{t("Case")}</span>
          <span className="text-right font-display tracking-[-0.02em]">
            {title.trim() || t("Untitled")}
          </span>
        </div>
        <div className="flex justify-between gap-3">
          <span className="text-muted">{t("I am")}</span>
          <span>{sideLabel(side)}</span>
        </div>
        <div className="flex justify-between gap-3">
          <span className="text-muted">{t("Others")}</span>
          <span className="text-right">{named.join(", ") || t("None added")}</span>
        </div>
        {!kr && <div className="flex justify-between gap-3">
          <span className="text-muted">{t("Budget")}</span>
          <span className="text-right">{formatBudget(budgetFromDraft(budget))}</span>
        </div>}
      </div>
      <ResidentNumberWarning />
      <FilePicker onPick={add}>
        {(open) => (
          <button
            type="button"
            onClick={open}
            {...dragProps}
            className={`flex flex-col items-center gap-2 rounded-input border border-dashed px-4 py-8 text-center transition-colors ${
              dragging ? "border-gold bg-warn-bg" : "border-line-input bg-subtle hover:border-line-hover"
            }`}
          >
            <UploadCloud size={26} className="text-muted" />
            <div className="font-display text-lg tracking-[-0.02em]">{t("Add documents")}</div>
            <div className="text-[12.5px] text-muted">
              {t("Tap to browse, or drag and drop. {limits}. They upload once your case is created.", { limits: describeLimits(limits) })}
            </div>
          </button>
        )}
      </FilePicker>
      {folderPicking && (
        <FolderPicker onPick={addFolder}>
          {(open) => (
            <button type="button" onClick={open} className="flex min-h-11 items-center gap-2 self-center rounded-full border border-line-input px-4 text-[13px]">
              <FolderUp size={15} aria-hidden />
              {t("Or choose a folder")}
            </button>
          )}
        </FolderPicker>
      )}
      {rejected.length > 0 && (
        <div role="alert" className="text-[13px] text-error">
          {rejected.join(" ")}
        </div>
      )}
      {files.length > 0 && (
        <div className="flex flex-col overflow-hidden rounded-input border border-line">
          {files.map((f, i) => (
            <div
              key={`${f.name}-${i}`}
              className="flex items-center gap-3 border-b border-line px-4 py-3 text-[13px] last:border-b-0"
            >
              <FileText size={15} className="text-gold" />
              <span className="min-w-0 flex-1 truncate">
                {folderOf(f) && <span className="text-muted">{folderOf(f)}/</span>}
                {f.name}
              </span>
              <button
                type="button"
                aria-label={t("Remove {name}", { name: f.name })}
                onClick={() => removeFile(i)}
                className="flex items-center justify-center text-muted"
              >
                <X size={16} />
              </button>
            </div>
          ))}
        </div>
      )}
    </Section>
  );
}
