"use client";

import { useEffect, useMemo, useState } from "react";
import { MoreHorizontal, RotateCcw, Trash2 } from "lucide-react";
import { isErasureUnavailable, useDeleteCaseNow, usePendingCases, useRestorePendingCase } from "@/lib/cases/queries";
import { useT } from "@/components/site/language-provider";
import { BottomSheet, SheetRow } from "@/components/mobile/bottom-sheet";
import { ActionMenu, type ActionMenuItem } from "@/components/ui/action-menu";
import { ErrorBox } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/lib/cn";
import { formatDayLocal } from "@/lib/format";
import type { T } from "@/lib/i18n/translate";
import { toast } from "@/lib/toast";

// The Pending deletion view of Your cases, on a site with a 30-day restore (UK, PH; KR deletes at
// once and never shows it). A deleted case waits here until its restore date: drawn as the cases
// list draws a case, a table row on desktop and a card on the phone, with Restore and Delete now in
// its menu.

type PendingCase = NonNullable<ReturnType<typeof usePendingCases>["data"]>[number];

/** Case, menu: the same row as the cases table, without the date and lawyer columns. */
const GRID = "grid grid-cols-[minmax(180px,1fr)_44px] items-center gap-4";

/** Now, moved on at each restore deadline so Restore goes once a case's date has passed. */
function useNow(items: PendingCase[] | undefined) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const deadlines = items?.filter((item) => !item.clientPurgeStarted).map((item) => Date.parse(item.clientPurgeAt)) ?? [];
    if (!deadlines.length) return;
    let timer: ReturnType<typeof setTimeout>;
    function refresh() {
      const current = Date.now();
      setNow(current);
      const next = Math.min(...deadlines.filter((deadline) => deadline > current));
      if (Number.isFinite(next)) timer = setTimeout(refresh, Math.min(next - current, 2_147_483_647));
    }
    timer = setTimeout(refresh, 0);
    return () => clearTimeout(timer);
  }, [items]);
  return now;
}

export function PendingCasesList({ mobile = false, search }: { mobile?: boolean; search: string }) {
  const t = useT();
  const pending = usePendingCases();
  const restore = useRestorePendingCase();
  const [deleting, setDeleting] = useState<PendingCase | null>(null);
  const [menuFor, setMenuFor] = useState<PendingCase | null>(null);
  const now = useNow(pending.data);

  const q = search.trim().toLowerCase();
  const rows = useMemo(
    // The soonest to go first.
    () => (pending.data ?? []).filter((item) => !q || item.caseName.toLowerCase().includes(q)).sort((a, b) => Date.parse(a.clientPurgeAt) - Date.parse(b.clientPurgeAt)),
    [pending.data, q],
  );

  const menu = (item: PendingCase): ActionMenuItem[] => [
    {
      label: t("Restore case"),
      icon: <RotateCcw size={14} />,
      disabled: restore.isPending || item.clientPurgeStarted || Date.parse(item.clientPurgeAt) <= now,
      onSelect: () => restore.mutate(item.id, { onSuccess: () => toast.success(t("Case restored.")) }),
    },
    { label: t("Delete now"), icon: <Trash2 size={14} />, danger: true, disabled: item.clientPurgeStarted, onSelect: () => setDeleting(item) },
  ];
  const when = (item: PendingCase) => (item.clientPurgeStarted ? t("Being deleted") : t("Restore until {date}", { date: formatDayLocal(item.clientPurgeAt) }));

  return (
    <>
      {pending.error && <ErrorBox message={pending.error.message} />}
      {restore.error && <ErrorBox message={restore.error.message} />}

      {rows.length > 0 &&
        (mobile ? (
          <ul className="flex flex-col gap-3">
            {rows.map((item) => (
              <li key={item.id} className="relative rounded-card border border-line bg-surface">
                <div className="flex flex-col gap-1.5 p-4">
                  <span className="line-clamp-2 pr-10 font-display text-[18px] leading-[1.25] tracking-[-0.01em] text-ink">{item.caseName}</span>
                  <span className="mt-1 flex items-center border-t border-line pt-2.5 text-[13px] font-medium text-muted">{when(item)}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMenuFor(item)}
                  aria-label={t("Actions for {title}", { title: item.caseName })}
                  aria-haspopup="dialog"
                  data-no-tap
                  className="absolute right-1 top-1 flex size-11 items-center justify-center rounded-full text-ink-2 active:bg-chip"
                >
                  <MoreHorizontal size={20} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <div>
            <div className={cn("border-b border-line px-4 py-3 text-[10px] font-semibold uppercase tracking-[1px] text-muted", GRID)}>
              <span>{t("Case")}</span>
              <span />
            </div>
            {rows.map((item) => (
              <div key={item.id} className={cn("rounded-lg border-b border-line px-4 py-4 transition-colors hover:bg-subtle", GRID)}>
                <div className="flex min-w-0 flex-col gap-1">
                  <span className="truncate font-display text-[16px] leading-tight tracking-[-0.02em] text-ink">{item.caseName}</span>
                  <span className="text-[12px] text-muted">{when(item)}</span>
                </div>
                <ActionMenu label={t("Actions for {title}", { title: item.caseName })} items={menu(item)} className="justify-self-end" />
              </div>
            ))}
          </div>
        ))}

      {!pending.isPending && !pending.error && rows.length === 0 && (
        <div className={cn("text-center text-ink-2", mobile ? "py-8 text-[14px]" : "py-10 text-sm")}>
          {q ? t("No cases match “{search}”.", { search: search.trim() }) : t("Nothing is waiting to be deleted.")}
        </div>
      )}

      {mobile && (
        <BottomSheet open={menuFor !== null} onClose={() => setMenuFor(null)} title={menuFor?.caseName ?? t("Case")}>
          <div role="menu" aria-label={t("Case actions")}>
            {(menuFor ? menu(menuFor) : []).map((item) => (
              <SheetRow
                key={item.label}
                icon={item.icon}
                danger={item.danger}
                disabled={item.disabled}
                onSelect={() => {
                  setMenuFor(null);
                  item.onSelect();
                }}
              >
                {item.label}
              </SheetRow>
            ))}
          </div>
        </BottomSheet>
      )}

      {deleting && <DeleteNowModal item={deleting} onClose={() => setDeleting(null)} />}
    </>
  );
}

/** What the Delete now dialog says when it fails. A case here was already pending deletion, so a
 * failed erasure (503 CASE_ERASURE_UNAVAILABLE) leaves it as it was, purge date unchanged (#913).
 * Said here, not passed on from the API: apiFetch hides a 5xx's message, and the API's is English only. */
export function deleteNowErrorText(err: Error, t: T) {
  if (isErasureUnavailable(err)) return t("We couldn't delete this case right now. It's still pending deletion, and you can try again later.");
  return err.message;
}

/** Delete now gives up what is left of the 30 days: said first, then confirmed. After a failure the
 * dialog stays open with Confirm deletion enabled, so the client can try again. */
function DeleteNowModal({ item, onClose }: { item: PendingCase; onClose: () => void }) {
  const t = useT();
  const remove = useDeleteCaseNow();
  return (
    <Modal open onClose={onClose} locked={remove.isPending} title={t("Delete this case now?")} subtitle={item.caseName}>
      <p className="text-[13.5px] leading-[1.5] text-ink-2">{t("Delete now and give up my 30-day restore period.")}</p>
      {remove.error && <ErrorBox message={deleteNowErrorText(remove.error, t)} />}
      <div className="flex justify-end gap-2.5">
        <Button variant="outline" onClick={onClose} disabled={remove.isPending}>
          {t("Cancel")}
        </Button>
        <Button
          variant="danger"
          disabled={remove.isPending}
          onClick={() =>
            remove.mutate(item.id, {
              onSuccess: () => {
                toast.success(t("Case deleted."));
                onClose();
              },
            })
          }
        >
          {remove.isPending ? t("Deleting…") : t("Confirm deletion")}
        </Button>
      </div>
    </Modal>
  );
}
