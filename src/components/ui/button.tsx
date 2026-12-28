import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "outline" | "ghost" | "social" | "dashed" | "danger" | "dark" | "soft" | "quiet";
type Size = "sm" | "md" | "lg" | "xl";

/* whitespace-nowrap: every size has a fixed height, so a label on two lines spills out of the pill
   (the Korean "초대 보 / 내기" under #406). A button that has to wrap a long label sets h-auto! and
   whitespace-normal! itself, as evidence-note-review.tsx does. */
const base =
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full font-semibold uppercase transition-colors disabled:opacity-40";

const variants: Record<Variant, string> = {
  primary: "bg-gold text-white tracking-[1.2px] hover:bg-gold-hover",
  outline:
    "border border-line bg-surface text-ink tracking-[1px] hover:border-line-hover",
  ghost: "text-muted tracking-[1px] hover:text-ink",
  social:
    "w-full border border-line-input bg-surface text-ink !normal-case !font-medium !text-[14px] tracking-normal gap-[10px] hover:border-line-hover",
  danger: "bg-error text-white tracking-[1.2px] hover:bg-error-ink",
  // The revised case screens: sentence-case pills, a near-black primary and a quieter outline.
  dark: "bg-primary text-white !normal-case !font-medium !text-[13px] tracking-normal hover:bg-ink",
  soft: "border border-line-input bg-surface text-ink !normal-case !font-medium !text-[13px] tracking-normal hover:border-line-hover",
  quiet: "text-ink-2 !normal-case !font-medium !text-[12.5px] tracking-normal hover:text-ink",
  dashed:
    "border border-dashed border-line-input text-ink-2 tracking-[1px] hover:border-line-hover",
};

/** On a phone the tall sizes (lg, xl) carry larger text: 15px, or 14px for the variants in capitals,
 * which run wider. */
const SENTENCE_CASE: ReadonlySet<Variant> = new Set(["dark", "soft", "quiet"]);

const sizes: Record<Size, string> = {
  sm: "h-[38px] px-5 text-[11px]",
  md: "h-[42px] px-[22px] text-[11px]",
  lg: "h-12 px-6 text-[11px] max-md:text-[14px]",
  xl: "h-[52px] px-6 text-[12px] max-md:text-[14px]",
};

export function buttonClass(
  variant: Variant = "primary",
  size: Size = "md",
  className?: string,
) {
  const tall = size === "lg" || size === "xl";
  return cn(base, variants[variant], sizes[size], tall && SENTENCE_CASE.has(variant) && "max-md:!text-[15px]", className);
}

/** ComponentProps, not ButtonHTMLAttributes: it carries `ref`, which React 19 passes like any prop. */
interface Props extends ComponentProps<"button"> {
  variant?: Variant;
  size?: Size;
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  type = "button",
  ...rest
}: Props) {
  return (
    <button
      type={type}
      className={buttonClass(variant, size, className)}
      {...rest}
    />
  );
}
