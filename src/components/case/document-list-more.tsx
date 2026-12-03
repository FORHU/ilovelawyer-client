"use client";

import { useEffect, useEffectEvent, useRef, type RefObject } from "react";
import { useT } from "@/components/site/language-provider";

export function DocumentListMore({ shown, total, onMore, scrollRoot }: {
  shown: number;
  total: number;
  onMore: (keyboard?: boolean) => void;
  scrollRoot: RefObject<HTMLDivElement | null>;
}) {
  const t = useT();
  const footer = useRef<HTMLDivElement>(null);
  const hasMore = shown < total;
  const loadOnScroll = useEffectEvent(() => onMore());
  useEffect(() => {
    if (!hasMore || !footer.current || !scrollRoot.current || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) loadOnScroll();
    }, { root: scrollRoot.current, rootMargin: "0px 0px 200px 0px" });
    observer.observe(footer.current);
    return () => observer.disconnect();
  }, [hasMore, shown, scrollRoot]);

  if (!total) return null;
  return (
    <div ref={footer} className="flex flex-wrap items-center justify-center gap-3 px-4 py-3 text-sm text-ink-2">
      <span role="status">{t("Showing {shown} of {total} documents", { shown, total })}</span>
      {hasMore && <button type="button" onClick={(event) => onMore(event.detail === 0)} className="min-h-11 rounded-full border border-line-input px-4 text-ink hover:bg-chip">
        {t("Load more documents")}
      </button>}
    </div>
  );
}
