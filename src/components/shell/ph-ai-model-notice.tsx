"use client"

import { useQuery } from "@tanstack/react-query"
import { apiFetch } from "@/lib/api/fetch"

interface Notice {
  audience: "clients" | "lawyers"
  model: string
  effectiveAfter: string
  active: boolean
}

export function PhAiModelNotice({ userId }: { userId: string }) {
  const { data } = useQuery({
    queryKey: ["ph-ai-model-notices", "clients", userId],
    queryFn: () => apiFetch<{ notices: Notice[] }>("/api/users/me/ai-model-notices"),
    refetchInterval: 30_000,
  })
  const notices = data?.notices.filter((notice) => notice.audience === "clients")
  if (!notices?.length) return null
  return <aside aria-label="AI provider notice" className="shrink-0 border-b bg-amber-50 px-4 py-2 text-sm text-slate-900 print:hidden">
    <strong>AI provider notice for Philippine clients</strong>
    <ul>{notices.map((notice) => <li key={notice.model}>
      {notice.active ? `${notice.model} is enabled.` : `${notice.model} may be enabled on or after ${new Date(notice.effectiveAfter).toLocaleString()}.`}
    </li>)}</ul>
    <p>When an enabled DeepSeek model is used, relevant case or document text when your AI processing choices allow it may be sent to DeepSeek in China. <a href="/privacy" className="underline">Read the privacy notice</a>.</p>
  </aside>
}
