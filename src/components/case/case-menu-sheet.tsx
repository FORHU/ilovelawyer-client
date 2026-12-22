"use client";

import { BottomSheet, SheetRow } from "@/components/mobile/bottom-sheet";
import { useT } from "@/components/site/language-provider";
import type { CaseAction } from "./use-case-actions";

/** A case's "…" menu on a phone, the same sheet from the cases list and from the case itself. */
export function CaseMenuSheet({ open, title, items, onClose }: { open: boolean; title: string; items: CaseAction[]; onClose: () => void }) {
  const t = useT();
  return (
    <BottomSheet open={open} onClose={onClose} title={title}>
      <div role="group" aria-label={t("Case actions")}>
        {items.map((item) => (
          <SheetRow
            key={item.label}
            icon={item.icon}
            danger={item.danger}
            disabled={item.disabled}
            onSelect={() => {
              onClose();
              item.onSelect();
            }}
          >
            {item.label}
          </SheetRow>
        ))}
      </div>
    </BottomSheet>
  );
}
