"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/components/site/language-provider";
import { msg } from "@/lib/i18n/msg";

// Placeholder wording until Hana's final T12 text (KR app update pack, D08) is approved by Korean
// counsel. When it lands, change this sentence and its Korean in locales/ko/auth.json, and bump the
// API's AGE_CONFIRMATION_VERSION so accounts record which wording they saw.
const AGE_CONFIRMATION_TEXT = msg("I confirm that I am 18 years of age or older.");

/** The "I am 18 or older" box at sign-up, on a site with asksAgeConfirmation. Never ticked for the
 * person: agreeing to the Terms doesn't tick it. */
export function AgeConfirmationCheckbox({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  const t = useT();
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="group flex cursor-pointer items-start gap-3 border-0 bg-transparent p-0 text-left"
    >
      <span className="relative mt-1 size-5 shrink-0 rounded-sm border-2 border-ink/40 bg-surface transition-colors group-hover:border-gold">
        {checked && <span className="absolute inset-0.5 rounded-[1px] bg-ink" />}
      </span>
      <span className="text-base leading-6.5 text-muted">{t(AGE_CONFIRMATION_TEXT)}</span>
    </button>
  );
}

/** Google's AGE_CONFIRMATION_REQUIRED step: a new account on a site with asksAgeConfirmation that
 * came from a Google button with no 18+ box beside it (Sign In, the one-tap sign-up). Continue
 * retries the same Google token with the confirmation; closing it creates nothing. */
export function AgeConfirmationDialog({
  open,
  pending,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  pending: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const t = useT();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [checked, setChecked] = useState(false);

  // Native <dialog> gives the focus trap, Escape and an inert background.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      onClose={() => {
        // Unticked for next time: the person ticks it for each sign-up attempt. Escape closes the
        // dialog without the parent knowing, so that counts as Cancel.
        setChecked(false);
        if (open) onCancel();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onCancel();
      }}
      aria-labelledby="age-confirmation-title"
      className="m-auto w-[calc(100%-2rem)] max-w-md flex-col rounded-lg border border-line bg-surface p-0 text-ink shadow-modal backdrop:bg-black/50 open:flex"
    >
      <div className="flex flex-col gap-4 px-6 pb-4 pt-6">
        <h2 id="age-confirmation-title" className="font-display text-2xl font-normal">
          {t("One more step")}
        </h2>
        <p className="text-sm text-muted">{t("Confirm your age to finish creating your account.")}</p>
        <AgeConfirmationCheckbox checked={checked} onChange={setChecked} />
      </div>

      <footer className="flex items-center justify-end gap-3 border-t border-line px-6 py-4">
        <button
          type="button"
          onClick={onCancel}
          className="cursor-pointer rounded-md border border-line bg-transparent px-5 py-2.5 text-xs font-medium uppercase tracking-[1px] text-ink transition-colors hover:border-gold"
        >
          {t("Cancel")}
        </button>
        <button
          type="button"
          disabled={!checked || pending}
          onClick={onConfirm}
          className="cursor-pointer rounded-md bg-navy-950 px-5 py-2.5 text-xs font-medium uppercase tracking-[1px] text-white transition-colors hover:bg-navy-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-950/40 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {pending ? t("Creating Account…") : t("Continue")}
        </button>
      </footer>
    </dialog>
  );
}
