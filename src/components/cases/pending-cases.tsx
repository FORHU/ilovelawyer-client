"use client";

import { useDeleteCaseNow, usePendingCases, useRestorePendingCase } from "@/lib/cases/queries";
import { useEffect, useState } from "react";
import { useT } from "@/components/site/language-provider";
import { useSite } from "@/components/site/site-provider";
import { Button } from "@/components/ui/button";
import { formatDayLocal } from "@/lib/format";

export function PendingCases() {
  const t = useT();
  const { archiveBeforeDelete } = useSite();
  const pending = usePendingCases();
  const restore = useRestorePendingCase();
  const remove = useDeleteCaseNow();
  const [confirming, setConfirming] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const deadlines = pending.data?.filter(item => !item.clientPurgeStarted).map(item => Date.parse(item.clientPurgeAt)) ?? [];
    if (!deadlines.length) return;
    let timer: ReturnType<typeof setTimeout>;
    function refresh() {
      const current = Date.now();
      setNow(current);
      const next = Math.min(...deadlines.filter(deadline => deadline > current));
      if (Number.isFinite(next)) timer = setTimeout(refresh, Math.min(next - current, 2_147_483_647));
    }
    timer = setTimeout(refresh, 0);
    return () => clearTimeout(timer);
  }, [pending.data]);
  // KR deletes a case for good at once (#1087): it has no Pending deletion.
  if (archiveBeforeDelete || !pending.data?.length) return null;
  return <section className="space-y-3">
    <h2 className="font-semibold">{t("Pending deletion")}</h2>
    {pending.data.map(item => <div key={item.id} className="flex flex-wrap items-center justify-between gap-3">
      <div><p>{item.caseName}</p><p className="text-sm text-muted">{t("Restore until {date}", { date: formatDayLocal(item.clientPurgeAt) })}</p></div>
      {!item.clientPurgeStarted && Date.parse(item.clientPurgeAt) > now && <Button variant="outline" disabled={restore.isPending} onClick={() => restore.mutate(item.id)}>{t("Restore")}</Button>}
      {confirming === item.id ? <div className="flex flex-wrap items-center gap-2">
        <span>{t("Delete now and give up my 30-day restore period.")}</span>
        <Button variant="outline" disabled={remove.isPending} onClick={() => setConfirming(null)}>{t("Cancel")}</Button>
        <Button variant="danger" disabled={remove.isPending} onClick={() => remove.mutate(item.id, { onSuccess: () => setConfirming(null) })}>{t("Confirm deletion")}</Button>
      </div> : <Button variant="outline" disabled={item.clientPurgeStarted} onClick={() => setConfirming(item.id)}>{t("Delete now")}</Button>}
    </div>)}
    {restore.error && <p role="alert">{restore.error.message}</p>}
    {remove.error && <p role="alert">{remove.error.message}</p>}
  </section>;
}
