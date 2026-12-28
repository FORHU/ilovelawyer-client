"use client";

import Link from "next/link";
import { cn } from "@/lib/cn";

/** The site's name as the landing pages write it, for the pages a visitor sees before signing in
 * (landing, legal, sign-in, not found) and the new-client flow. It leads home, unless `home` is false. `className` sets its
 * size and colour. */
export function Wordmark({ home = true, className = "text-[20px] text-inherit hover:text-inherit" }: { home?: boolean; className?: string }) {
  const look = cn("font-display inline-flex min-h-11 items-center whitespace-nowrap tracking-[-0.02em]", className);
  return home ? (
    <Link href="/" className={cn("no-underline", look)}>
      ilovelawyer
    </Link>
  ) : (
    <span className={look}>ilovelawyer</span>
  );
}
