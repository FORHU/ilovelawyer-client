import Image from "next/image";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Wordmark. Source is 1070x266. `height` is in px (20-24 in the prototype). */
/** The lockup: dark lettering, or white in dark mode (the theme's `dark:` variant picks one). Both
 * are preloaded: either can be the first thing painted. */
export function Logo({ height = 22, className }: { height?: number; className?: string }) {
  const width = Math.round(height * (1070 / 266));
  const style = { height, width: "auto" } as const;
  return (
    <>
      <Image src="/brand/lockup-light.png" alt="ilovelawyer" width={width} height={height} priority className={cn("dark:hidden", className)} style={style} />
      <Image src="/brand/lockup-dark.png" alt="ilovelawyer" width={width} height={height} priority className={cn("hidden dark:block", className)} style={style} />
    </>
  );
}

/** Round AI avatar mark. */
export function AiMark({ size = 26, className }: { size?: number; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("shrink-0 self-start overflow-hidden rounded-full border border-line", className)}
      style={{ width: size, height: size }}
    >
      <Image src="/brand/mark-light.png" alt="" width={size} height={size} className="size-full dark:hidden" />
      <Image src="/brand/mark-dark.png" alt="" width={size} height={size} className="hidden size-full dark:block" />
    </span>
  );
}

/** 10px / 600 / uppercase / 1px tracking. Gold by default. */
export function Eyebrow({
  children,
  muted,
  className,
}: {
  children: ReactNode;
  muted?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "text-[10px] font-semibold uppercase tracking-[1px]",
        muted ? "text-muted" : "text-gold",
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Initials circle. */
export function Avatar({
  initials,
  size = 28,
  className,
}: {
  initials: string;
  size?: number;
  className?: string;
}) {
  return (
    <div
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full border border-line bg-chip font-semibold",
        className,
      )}
      style={{ width: size, height: size, fontSize: size >= 36 ? 12 : 11 }}
    >
      {initials}
    </div>
  );
}

export function initialsOf(name: string, max = 2) {
  return name
    .split(/[ .]+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join("")
    .slice(0, max)
    .toUpperCase();
}

/** Key-value table used by Overview tabs. */
export function KeyValueTable({ rows }: { rows: { k: string; v: string }[] }) {
  return (
    <div className="overflow-hidden rounded-card border border-line">
      {rows.map((r) => (
        <div
          key={r.k}
          className="flex justify-between gap-4 border-b border-line px-[18px] py-[14px] text-sm last:border-b-0"
        >
          <span className="shrink-0 text-muted">{r.k}</span>
          <span className="text-right leading-normal">{r.v}</span>
        </div>
      ))}
    </div>
  );
}
