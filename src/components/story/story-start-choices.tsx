"use client";

import { useState } from "react";
import { Keyboard, Mic, Plus } from "lucide-react";
import { OnboardingHeading } from "@/components/onboarding/onboarding-frame";
import { useT } from "@/components/site/language-provider";
import { useSite } from "@/components/site/site-provider";
import { Button } from "@/components/ui/button";
import { storySuggestions } from "@/lib/cases/story";
import { cn } from "@/lib/cn";

type StartChoicesProps = {
  onTalk: () => void;
  onType: () => void;
  onPick: (text: string) => void;
  onUseForm?: () => void;
  error?: string | null;
};

/** How many starters a phone shows before "More…", so the form link stays on the first screen. */
const PHONE_STARTERS = 4;

/** Ways to start (storySuggestions, with this site's own). A tap hands the suggestion over in the
 * client's language, to go in the box. `grouped` names each kind of problem over its prompts, where
 * there's room for it (a desktop); a phone shows the first few as one list, then "More…", and
 * "Something else" (`onOther`) for a problem none of them fits. */
export function StorySuggestions({ onPick, onOther, grouped }: { onPick: (text: string) => void; onOther?: () => void; grouped: boolean }) {
  const t = useT();
  const groups = storySuggestions(useSite().code);
  const [all, setAll] = useState(false);
  const chip = (prompt: string) => (
    <button
      key={prompt}
      type="button"
      onClick={() => onPick(t(prompt))}
      className="flex min-h-11 items-center gap-1.5 rounded-full border border-line-input bg-surface py-2 pl-3 pr-4 text-left text-[14.5px] leading-snug text-ink transition-colors hover:border-line-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold active:bg-chip motion-reduce:transition-none"
    >
      <Plus size={15} className="shrink-0 text-gold" aria-hidden="true" />
      {t(prompt)}
    </button>
  );
  if (!grouped) {
    const prompts = groups.flatMap((group) => group.prompts);
    const shown = all ? prompts : prompts.slice(0, PHONE_STARTERS);
    const plain =
      "flex min-h-11 items-center rounded-full border border-dashed border-line-input px-4 py-2 text-[14.5px] font-medium text-ink-2 transition-colors hover:border-line-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold motion-reduce:transition-none";
    return (
      <div className="flex flex-wrap gap-2">
        {shown.map(chip)}
        {shown.length < prompts.length && (
          <button type="button" onClick={() => setAll(true)} className={plain}>
            {t("More…")}
          </button>
        )}
        {onOther && (
          <button type="button" onClick={() => onOther()} className={plain}>
            {t("Something else")}
          </button>
        )}
      </div>
    );
  }
  // Columns follow the room it's given (a container query), not the window: the first screen's side
  // panel is narrower than the editor's full width.
  const starter = (prompt: string) => (
    <li key={prompt}>
      <button
        type="button"
        onClick={() => onPick(t(prompt))}
        className="group flex min-h-11 w-full items-center gap-2.5 rounded-xl border border-line bg-surface px-3 py-2 text-left text-[14px] leading-snug text-ink transition-colors hover:border-line-hover hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold active:bg-chip motion-reduce:transition-none"
      >
        <Plus size={15} className="shrink-0 text-gold" aria-hidden="true" />
        <span className="min-w-0">{t(prompt)}</span>
      </button>
    </li>
  );
  return (
    <div className="@container">
      <div className="grid grid-cols-1 gap-x-4 gap-y-4 @md:grid-cols-2 @3xl:grid-cols-4">
        {groups.map((group) => (
          <div key={group.area} role="group" aria-labelledby={`starter-${group.area}`} className="flex flex-col gap-2">
            <p id={`starter-${group.area}`} className="text-[12.5px] font-semibold text-ink-2">
              {t(group.area)}
            </p>
            <ul className="flex flex-col gap-1.5">{group.prompts.map(starter)}</ul>
          </div>
        ))}
      </div>
    </div>
  );
}

/** The big mic on a phone's first screen. A flat halo (no blur) marks it as the way in without a glow. */
function TalkButton({ onTalk }: { onTalk: () => void }) {
  const t = useT();
  return (
    <button
      type="button"
      onClick={onTalk}
      data-no-tap
      aria-label={t("Tap to start talking")}
      className="flex size-18 shrink-0 items-center justify-center rounded-full bg-gold text-white shadow-[0_0_0_8px_var(--color-gold-soft)] transition-[background-color,transform] hover:bg-gold-hover active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-[12px] focus-visible:outline-gold motion-reduce:transition-none"
    >
      <Mic size={28} aria-hidden="true" />
    </button>
  );
}

/** The way out to the form, and what the AI's answers are (and aren't). */
export function FormLink({ onUseForm, center }: { onUseForm: () => void; center?: boolean }) {
  const t = useT();
  return (
    <div className={cn("flex flex-col gap-1", center ? "items-center text-center" : "items-start")}>
      <button type="button" onClick={onUseForm} data-no-tap className="min-h-11 text-[14px] font-medium text-ink-2 underline underline-offset-4 hover:text-ink">
        {t("Prefer a form? Fill it in instead")}
      </button>
    </div>
  );
}

export function Disclaimer() {
  const t = useT();
  return <p className="text-[12.5px] text-ink-2">{t("AI guidance, not legal advice.")}</p>;
}

function TalkChoice({ onTalk, onType }: Pick<StartChoicesProps, "onTalk" | "onType">) {
  const t = useT();
  return (
    <div className="flex flex-col items-center gap-3 rounded-3xl border border-line bg-surface px-5 py-8 md:py-12">
      <TalkButton onTalk={onTalk} />
      <p className="mt-2 text-[15px] font-medium text-ink">{t("Tap to start talking")}</p>
      <Button variant="soft" size="md" onClick={() => onType()}>
        <Keyboard size={18} aria-hidden="true" />{t("Type it instead")}
      </Button>
      <Disclaimer />
    </div>
  );
}

export function StoryStartChoices({ onTalk, onType, onPick, onUseForm, error }: StartChoicesProps) {
  const t = useT();
  return (
    <>
      <OnboardingHeading eyebrow={t("Your story")} title={t("What would you like help with?")}>
        {t("Talk the way you’d tell a friend. We’ll ask about anything we need.")}
      </OnboardingHeading>
      {error && (
        <p role="alert" className="text-[14px] text-error">
          {t(error)}
        </p>
      )}
      <TalkChoice onTalk={onTalk} onType={onType} />
      <section aria-labelledby="story-suggestions-title" className="flex flex-col gap-2.5">
        <h2 id="story-suggestions-title" className="text-[14px] font-medium text-ink-2">
          {t("Or start from one of these")}
        </h2>
        <StorySuggestions grouped={false} onPick={onPick} onOther={onType} />
      </section>
      {onUseForm && <FormLink onUseForm={onUseForm} center />}
    </>
  );
}
