"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { useToasts, type Toast } from "@/lib/toast";
import { useT } from "@/components/site/language-provider";

/** How long a toast stays up. Long enough to read two lines and follow its link. */
const TOAST_MS = 7000;

const TONES = {
  success: { Icon: CircleCheck, border: "border-success-line", icon: "text-success-ink" },
  info: { Icon: Info, border: "border-line", icon: "text-ink-2" },
  warning: { Icon: TriangleAlert, border: "border-warn-line", icon: "text-warn-ink" },
  error: { Icon: CircleAlert, border: "border-error-line", icon: "text-error-ink" },
} as const;

function ToastCard({ toast }: { toast: Toast }) {
  const dismiss = useToasts((s) => s.dismiss);
  const t = useT();
  const tone = TONES[toast.tone ?? "success"];
  // The clock stops while the pointer is over the toast or focus is in it, so it doesn't close
  // while someone is reading it or tabbing to its link, and picks up where it left off after.
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const remaining = useRef(toast.durationMs ?? TOAST_MS);
  const paused = hovered || focused;
  useEffect(() => {
    // null: it stays until the person dismisses it.
    if (toast.durationMs === null || paused) return;
    const started = Date.now();
    const id = setTimeout(() => dismiss(toast.id), remaining.current);
    return () => {
      clearTimeout(id);
      remaining.current = Math.max(0, remaining.current - (Date.now() - started));
    };
  }, [toast.id, toast.durationMs, paused, dismiss]);

  return (
    <div
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false);
      }}
      role={toast.tone === "error" ? "alert" : "status"}
      className={cn("pointer-events-auto flex w-full max-w-[400px] items-start gap-3 rounded-card border bg-surface p-4 shadow-[0_10px_30px_rgb(0_0_0/0.12)]", tone.border)}
      style={{ animation: "fade-in .15s ease" }}
    >
      <tone.Icon size={18} className={cn("mt-0.5 shrink-0", tone.icon)} aria-hidden />
      <div className="flex min-w-0 flex-1 flex-col gap-1 break-keep [overflow-wrap:anywhere]">
        <p className="text-[14px] font-semibold text-ink">{toast.title}</p>
        {toast.description && <p className="max-h-[40dvh] overflow-y-auto text-[13px] leading-[1.55] text-ink-2">{toast.description}</p>}
        {!!toast.items?.length && (
          <ul className="mt-1 flex max-h-[30dvh] flex-col gap-2 overflow-y-auto text-[13px] leading-[1.45]">
            {toast.items.map((item, i) => (
              <li key={`${i}:${item.label}`} className="flex flex-col">
                <span className="font-medium text-ink">{item.label}</span>
                <span className="text-ink-2">{item.detail}</span>
              </li>
            ))}
          </ul>
        )}
        {toast.link && (
          <Link href={toast.link.href} onClick={() => { dismiss(toast.id); toast.link?.onClick?.(); }} className="mt-0.5 self-start text-[13px] font-medium">
            {toast.link.label}
          </Link>
        )}
      </div>
      <button type="button" aria-label={t("Dismiss")} onClick={() => dismiss(toast.id)} className="-mr-1 -mt-1 flex size-8 shrink-0 items-center justify-center text-ink-2">
        <X size={16} />
      </button>
    </div>
  );
}

/** Mounted once in the signed-in app shell: the toasts from toast.success() / info() / error(), newest at the bottom.
 * Above modals, and above the phone's bottom tab bar. */
export function Toaster() {
  const toasts = useToasts((s) => s.toasts);
  // Mount the live region before inserting messages queued during sign-in.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <div data-toaster aria-live="polite" className="pointer-events-none fixed inset-x-3 bottom-[calc(84px+env(safe-area-inset-bottom))] z-[9010] flex flex-col items-center gap-2 md:inset-x-auto md:bottom-6 md:right-6 md:items-end">
      {ready && toasts.map((item) => (
        <ToastCard key={item.id} toast={item} />
      ))}
    </div>
  );
}
