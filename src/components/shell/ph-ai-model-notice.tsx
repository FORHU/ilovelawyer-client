"use client"

import { useEffect } from "react"
import { useQuery } from "@tanstack/react-query"
import { apiFetch } from "@/lib/api/fetch"
import { toast } from "@/lib/toast"

interface Notice {
  audience: "clients" | "lawyers"
  model: string
  effectiveAfter: string
  active: boolean
}

const TOAST_KEY = "ph-ai-model-notice"
/** Long enough to read three lines and reach the privacy link; the toast also waits while hovered or focused. */
const NOTICE_MS = 15_000

/** What the notice says, so the same list isn't shown twice in a session but a change shows at once. */
function signatureOf(notices: Notice[]) {
  return notices.map((n) => `${n.model}:${n.active ? "active" : n.effectiveAfter}`).sort().join("|")
}

/** The DeepSeek advance notice for PH clients, as a warning toast: once a browser session, and again
 * straight away when the notices change (a model is scheduled, or a scheduled one goes live). */
export function PhAiModelNotice({ userId }: { userId: string }) {
  const { data } = useQuery({
    queryKey: ["ph-ai-model-notices", "clients", userId],
    queryFn: () => apiFetch<{ notices: Notice[] }>("/api/users/me/ai-model-notices"),
    refetchInterval: 30_000,
  })
  const notices = data?.notices.filter((notice) => notice.audience === "clients")
  const signature = notices?.length ? signatureOf(notices) : null

  useEffect(() => {
    if (!notices?.length || !signature) return
    const seenKey = `${TOAST_KEY}:${userId}`
    // The 30s refetch and moving between pages land here too: only a new list shows the toast.
    try {
      if (sessionStorage.getItem(seenKey) === signature) return
      sessionStorage.setItem(seenKey, signature)
    } catch {
      // No storage (private mode): show it, as the banner always did.
    }
    toast.warning("AI provider notice for Philippine clients", {
      key: TOAST_KEY,
      durationMs: NOTICE_MS,
      items: notices.map((notice) => ({
        label: notice.model,
        detail: notice.active ? "Enabled." : `May be enabled on or after ${new Date(notice.effectiveAfter).toLocaleString()}.`,
      })),
      description: "When an enabled DeepSeek model is used, relevant case or document text when your AI processing choices allow it may be sent to DeepSeek in China.",
      link: { href: "/privacy", label: "Read the privacy notice" },
    })
    // `notices` is rebuilt every render; `signature` is what changes when they do.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, userId])

  return null
}
