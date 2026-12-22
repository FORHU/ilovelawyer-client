"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import { useDevice } from "@/components/device/device-provider";
import { BottomSheet } from "@/components/mobile/bottom-sheet";
import { useLanguage } from "@/components/site/language-provider";
import { useSite } from "@/components/site/site-provider";
import { Modal } from "@/components/ui/modal";
import { useSession } from "@/lib/auth/session";
import { approvalAlertType, approvalCaseHref, listApprovalAlerts, markApprovalRead, type ApprovalAlert } from "@/lib/lawyer-requests/approval-alerts";
import { getAppSocket } from "@/lib/socket";

export function ConsultationAlerts() {
  const site = useSite();
  const user = useSession((state) => state.user);
  return site.code === "KR" && user?.role === "USER" ? <ClientBell key={user.id} userId={user.id} /> : null;
}

function ClientBell({ userId }: { userId: string }) {
  const [open, setOpen] = useState(false);
  const { t, locale } = useLanguage();
  const mobile = useDevice() === "mobile";
  const queries = useQueryClient();
  const router = useRouter();
  const key = ["kr-consultation-alerts", userId];
  const unread = useQuery({
    queryKey: [...key, "unread"],
    queryFn: () => listApprovalAlerts(null, true),
    refetchInterval: 60_000,
  });
  const list = useInfiniteQuery({
    queryKey: [...key, "history"],
    queryFn: ({ pageParam }) => listApprovalAlerts(pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
    enabled: open,
  });
  useEffect(() => {
    const socket = getAppSocket();
    const refresh = () => { void queries.invalidateQueries({ queryKey: ["kr-consultation-alerts", userId] }); };
    const onNotice = (notice: { type?: string } | null) => {
      if (notice?.type === approvalAlertType) refresh();
    };
    socket.on("notification:new", onNotice);
    socket.on("connect", refresh);
    return () => {
      socket.off("notification:new", onNotice);
      socket.off("connect", refresh);
    };
  }, [queries, userId]);

  const select = useMutation({
    mutationFn: async (notice: ApprovalAlert) => {
      if (!notice.isRead) await markApprovalRead(notice.id);
      return approvalCaseHref(notice.link);
    },
    onSuccess: (href) => {
      void queries.invalidateQueries({ queryKey: key });
      if (href) {
        setOpen(false);
        router.push(href);
      }
    },
  });
  const hasUnread = Boolean(unread.data?.notifications.length);
  const notices = list.data?.pages.flatMap((page) => page.notifications) ?? [];

  const content = (
    <>
      {list.isPending && <p role="status">{t("Loading…")}</p>}
      {list.isError && <div role="alert">
        <p>{t("Couldn’t load consultation alerts.")}</p>
        <button type="button" className="underline" onClick={() => {
          if (list.isFetchNextPageError) void list.fetchNextPage();
          else void list.refetch();
        }}>{t("Try again")}</button>
      </div>}
      {list.isSuccess && notices.length === 0 && <p>{t("No consultation alerts yet.")}</p>}
      {notices.length > 0 && <ul className="divide-y divide-line">
        {notices.map((notice) => (
          <li key={notice.id}>
            <button type="button" disabled={select.isPending} onClick={() => select.mutate(notice)}
              className="w-full rounded px-2 py-3 text-left hover:bg-subtle">
              <span className="block font-semibold">{notice.title}</span>
              <span className="my-1 block text-sm text-ink-2">{notice.message}</span>
              <time className="text-xs text-ink-2" dateTime={notice.createdAt}>
                {new Date(notice.createdAt).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" })}
              </time>
              {!notice.isRead && <span className="ml-2 text-xs font-semibold">{t("Unread alert")}</span>}
            </button>
          </li>
        ))}
      </ul>}
      {select.isError && <p role="alert">{t("Couldn’t open this alert. Try again.")}</p>}
      {list.hasNextPage && !list.isFetchNextPageError && <button type="button" disabled={list.isFetchingNextPage}
        onClick={() => void list.fetchNextPage()} className="underline">{t("Show more")}</button>}
    </>
  );

  return (
    <>
      <button type="button" aria-haspopup="dialog" aria-expanded={open}
        aria-label={hasUnread ? t("Consultation alerts, unread") : t("Consultation alerts")}
        onClick={() => { select.reset(); setOpen(true); }}
        className="relative inline-flex size-10 shrink-0 items-center justify-center rounded-full text-ink-2 hover:bg-subtle">
        <Bell size={19} aria-hidden="true" />
        {hasUnread && <span aria-hidden="true" className="absolute right-2 top-2 size-2 rounded-full bg-gold" />}
      </button>
      {mobile ? (
        <BottomSheet open={open} title={t("Consultation alerts")} onClose={() => setOpen(false)}>
          <div className="flex flex-col items-start gap-4 px-3 pb-2 pt-1 [&>ul]:w-full">{content}</div>
        </BottomSheet>
      ) : (
        <Modal open={open} title={t("Consultation alerts")} onClose={() => setOpen(false)}>{content}</Modal>
      )}
    </>
  );
}
