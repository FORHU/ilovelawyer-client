"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, History } from "lucide-react";
import { useLanguage } from "@/components/site/language-provider";
import { useSession } from "@/lib/auth/session";
import { conversationHref, conversationKeys, listConversations } from "@/lib/cases/conversations";

export function ConversationHistory() {
  const { t, locale } = useLanguage();
  const userId = useSession((s) => s.user?.id);
  const [open, setOpen] = useState(false);
  const [limit, setLimit] = useState(8);
  const history = useQuery({ queryKey: conversationKeys.list(userId), queryFn: listConversations, enabled: !!userId && open, staleTime: 0 });
  const items = history.data?.conversations ?? [];
  return (
    <details className="group rounded-input border border-line bg-surface text-sm" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-4 font-medium text-ink-2">
        <History size={16} aria-hidden />{t("Conversation history")}
        <ChevronRight size={15} aria-hidden className="ml-auto group-open:rotate-90" />
      </summary>
      {open && (
        <div className="max-h-56 overflow-y-auto border-t border-line px-4 py-2">
          {history.isPending && <p role="status">{t("Loading…")}</p>}
          {history.error && <p role="alert">{history.error.message} <button type="button" className="underline" onClick={() => void history.refetch()}>{t("Try again")}</button></p>}
          {history.isSuccess && !items.length && <p className="py-2 text-muted">{t("Your saved conversations will appear here.")}</p>}
          <ul>
            {items.slice(0, limit).map((item) => (
              <li key={item.id}>
                <Link href={conversationHref(item)} className="flex min-h-11 items-center justify-between gap-3 border-b border-line py-2 text-ink hover:underline">
                  <span className="truncate">{item.title || t("Untitled conversation")}</span>
                  <time dateTime={item.updatedAt} className="shrink-0 text-xs text-muted">{new Date(item.updatedAt).toLocaleDateString(locale)}</time>
                </Link>
              </li>
            ))}
          </ul>
          {items.length > limit && <button type="button" className="min-h-11 underline" onClick={() => setLimit(limit + 8)}>{t("Show more")}</button>}
        </div>
      )}
    </details>
  );
}
