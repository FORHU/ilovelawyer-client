"use client";

import { useMutation } from "@tanstack/react-query";
import { useT } from "@/components/site/language-provider";
import { apiFetch } from "@/lib/api/fetch";
import { useSession } from "@/lib/auth/session";

export function PrivacyNoticeBanner({ userId }: { userId: string }) {
  const t = useT();
  const seen = useMutation({
    mutationFn: () => apiFetch<{ privacyNoticeNeedsReview: boolean }>("/api/users/me/privacy-notice-seen", { method: "POST" }),
    onSuccess: (notice) => {
      const { user, setUser } = useSession.getState();
      if (user?.id === userId) setUser({ ...user, ...notice });
    },
  });

  return (
    <aside aria-label={t("Read the privacy notice")} className="flex flex-wrap items-center gap-3 border-b bg-surface px-4 py-2 text-sm">
      <span>{t("Please review the current privacy notice.")}</span>
      <a className="underline" href="/privacy" target="_blank" rel="noopener noreferrer">{t("Read the privacy notice")}</a>
      <button type="button" className="font-semibold underline" disabled={seen.isPending} onClick={() => seen.mutate()}>
        {t("Dismiss")}
      </button>
      {seen.isError && <span role="alert">{t("Couldn't save your changes. Try again.")}</span>}
    </aside>
  );
}
