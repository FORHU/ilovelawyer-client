"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLanguage } from "@/components/site/language-provider";
import { apiFetch } from "@/lib/api/fetch";
import { fetchMe } from "@/lib/auth/api";
import type { SessionUser } from "@/lib/auth/session";
import { reviewableVersion } from "@/lib/marketing/privacy";

export function PrivacyNoticeBanner({ userId }: { userId: string }) {
  const { t, lang } = useLanguage();
  const cache = useQueryClient();
  const queryKey = ["auth", "privacy-notice", userId] as const;
  const { data: user } = useQuery({ queryKey, queryFn: fetchMe });
  const seen = useMutation({
    mutationFn: (version: string) => apiFetch<Pick<SessionUser, "privacyNoticeNeedsReview" | "privacyNoticeCurrentVersion">>(
      "/api/users/me/privacy-notice-seen", { method: "POST", body: JSON.stringify({ version }) }),
    onSuccess: (notice, version) => cache.setQueryData<SessionUser>(queryKey, (old) =>
      old?.id === userId && old.privacyNoticeCurrentVersion === version ? { ...old, ...notice } : old),
    onError: () => cache.invalidateQueries({ queryKey, exact: true }),
    retry: false,
  });

  if (user?.id !== userId || !user.privacyNoticeNeedsReview) return null;
  const version = reviewableVersion(window.location.host, user.tenant?.code, lang, user.privacyNoticeCurrentVersion);
  if (!version) return null;

  return (
    <aside aria-label={t("Read the Privacy Policy")} className="flex flex-wrap items-center gap-3 border-b bg-surface px-4 py-2 text-sm">
      <span>{t("Please review the current privacy notice.")}</span>
      <a className="underline" href="/privacy" target="_blank" rel="noopener noreferrer">{t("Read the Privacy Policy")}</a>
      <button type="button" className="font-semibold underline" disabled={seen.isPending} onClick={() => seen.mutate(version)}>
        {t("Dismiss")}
      </button>
      {seen.isError && <span role="alert">{t("Couldn’t save your answer. Try again.")}</span>}
    </aside>
  );
}
