"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Folds its content away to no height, sliding rather than jumping so the content below doesn't
 * leap under the client's finger. Folded content is inert: no tab stop, nothing read out. */
export function Fold({ folded, children }: { folded: boolean; children: ReactNode }) {
  return (
    <div
      inert={folded}
      className={cn(
        "grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none",
        folded ? "grid-rows-[0fr]" : "grid-rows-[1fr]",
      )}
    >
      <div className="min-h-0 overflow-hidden">{children}</div>
    </div>
  );
}
