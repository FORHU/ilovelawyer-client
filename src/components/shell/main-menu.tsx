"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CircleHelp, Folder, Menu, Plus, Scale, SlidersHorizontal } from "lucide-react";
import { useDraftNav } from "@/components/cases/drafts";
import { BottomSheet, SheetRow } from "@/components/mobile/bottom-sheet";
import { useSite } from "@/components/site/site-provider";
import { useT } from "@/components/site/language-provider";
import { useTour } from "@/lib/tour/store";

/** The phone's way to the rest of the app from a screen with no top bar or tab bar (isImmersive):
 * the sidebar's pages, New case and the guide, in a sheet (#447). */
export function MainMenuButton() {
  const router = useRouter();
  const t = useT();
  const [open, setOpen] = useState(false);
  const { startNew } = useDraftNav();
  // No "Find a lawyer" on a site without lawyers yet, as in the sidebar.
  const lawyersOpen = useSite().clientRequests === "open";
  const items = [
    { label: t("Cases"), Icon: Folder, go: () => router.push("/cases") },
    { label: t("New case"), Icon: Plus, go: () => { startNew(); router.push("/cases/new"); } },
    ...(lawyersOpen ? [{ label: t("Find a lawyer"), Icon: Scale, go: () => router.push("/lawyers") }] : []),
    { label: t("Settings"), Icon: SlidersHorizontal, go: () => router.push("/settings") },
    { label: t("Guide"), Icon: CircleHelp, go: () => useTour.getState().setGuideOpen(true) },
  ];
  return (
    <>
      <button
        type="button"
        aria-label={t("Main menu")}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        data-no-tap
        className="flex size-11 shrink-0 items-center justify-center rounded-full text-ink-2 active:bg-chip"
      >
        <Menu size={20} aria-hidden="true" />
      </button>
      <BottomSheet open={open} onClose={() => setOpen(false)} title={t("Main menu")}>
        <nav aria-label={t("Main menu")}>
          {items.map(({ label, Icon, go }) => (
            <SheetRow key={label} icon={<Icon size={18} />} onSelect={() => { setOpen(false); go(); }}>
              {label}
            </SheetRow>
          ))}
        </nav>
      </BottomSheet>
    </>
  );
}
