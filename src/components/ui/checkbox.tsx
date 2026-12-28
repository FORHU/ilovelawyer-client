import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

// One look for the consent boxes (sign-up's Terms and 18+ boxes, the Google 18+ dialog): a 20px box,
// mt-1 to sit on the first 26px line of its leading-6.5 label, gap-3 to the label. So both kinds
// below line up in one column, box over box and label over label, on every site.
const BOX = "relative mt-1 size-5 shrink-0 rounded-sm border-2 border-ink/40 bg-surface transition-colors";
const LABEL = "text-base leading-6.5 text-muted";

function Tick({ checked }: { checked: boolean }) {
  return checked ? <span className="absolute inset-0.5 rounded-[1px] bg-ink" /> : null;
}

/** A checkbox whose label is plain text: the whole row is the checkbox, so tapping the words ticks it
 * too. The row is the tap target (44px tall on phones, globals.css); the box stays 20px. */
export function Checkbox({ checked, onChange, children }: { checked: boolean; onChange: (checked: boolean) => void; children: ReactNode }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="group flex cursor-pointer items-start gap-3 border-0 bg-transparent p-0 text-left"
    >
      <span aria-hidden className={cn(BOX, "group-hover:border-gold")}>
        <Tick checked={checked} />
      </span>
      <span className={LABEL}>{children}</span>
    </button>
  );
}

/** A checkbox whose label holds its own button or link (the Terms of Service link), so only the box is
 * the checkbox, named by `label`. The box skips the phones' 44px button rule (data-no-tap), which would
 * grow it to 44px, and gets an invisible 44px hit area instead (20px + 2 × 12px). */
export function CheckboxWithLinks({
  checked,
  onClick,
  label,
  title,
  dimmed = false,
  children,
}: {
  checked: boolean;
  onClick: () => void;
  label: string;
  title?: string;
  /** Shown faded: it can't be ticked yet, and clicking it says why. */
  dimmed?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex items-start gap-3">
      <button
        type="button"
        role="checkbox"
        aria-checked={checked}
        aria-label={label}
        title={title}
        onClick={onClick}
        data-no-tap
        className={cn(BOX, "cursor-pointer p-0 before:absolute before:-inset-3 before:content-[''] hover:border-gold", dimmed && "opacity-50")}
      >
        <Tick checked={checked} />
      </button>
      <p className={cn("m-0", LABEL)}>{children}</p>
    </div>
  );
}
