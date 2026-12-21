import type { InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

export const inputClass =
  "h-12 w-full box-border rounded-input border border-line-input bg-surface px-[14px] text-[15px] text-ink outline-none transition-colors focus:border-ink-2";

/** A checkbox beside its label, in the app's ink rather than the browser's blue. Sits on the middle
 * of the label's first line, not the middle of the whole label, so a long name wraps under the text
 * and never under the box: the offset is half of what a line box has over the 1rem box, which holds
 * at any font size or zoom. Use it on a `flex items-start` label whose text is in a span. */
export const checkboxClass = "mt-[calc((1lh-1rem)/2)] size-4 shrink-0 accent-ink";

export function TextInput({
  className,
  ...rest
}: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(inputClass, className)} {...rest} />;
}

/** Small field: 12px / 600 / #6b6b6b label (onboarding, payment). */
export function Field({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-xs font-semibold text-ink-2">
        {label}
      </label>
      {children}
    </div>
  );
}

/** Wizard label: 10px / 700 / uppercase / 1px tracking. */
export function WizardLabel({
  children,
  htmlFor,
}: {
  children: ReactNode;
  htmlFor?: string;
}) {
  return (
    <label
      htmlFor={htmlFor}
      className="text-[10px] font-bold uppercase tracking-[1px] text-ink-2"
    >
      {children}
    </label>
  );
}

export function TextArea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(inputClass, "h-auto resize-y py-3 leading-[1.5]", className)} {...rest} />;
}
