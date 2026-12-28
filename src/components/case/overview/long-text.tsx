"use client";

import { useEffect, useId, useRef, useState, type Ref } from "react";
import { cn } from "@/lib/cn";
import { useT } from "@/components/site/language-provider";

/** A long answer in the case details ("What happened", "What you want"): the first four lines, and
 * a Show more that opens the rest in place, so the page scrolls as one instead of holding a small
 * box with a scrollbar of its own inside it (#409). The toggle only shows when the text runs past
 * those lines; measured on the page itself, so it follows the screen width and font size. */
export function LongText({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);
  const ref = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || expanded || typeof ResizeObserver === "undefined") return;
    const measure = () => setOverflows(el.scrollHeight > el.clientHeight + 1);
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [expanded, text]);

  return <LongTextView text={text} expanded={expanded} overflows={overflows} onToggle={() => setExpanded((v) => !v)} textRef={ref} />;
}

/** LongText's markup for a given state, apart from the measuring. */
export function LongTextView({
  text,
  expanded,
  overflows,
  onToggle,
  textRef,
}: {
  text: string;
  expanded: boolean;
  overflows: boolean;
  onToggle: () => void;
  textRef?: Ref<HTMLParagraphElement>;
}) {
  const t = useT();
  const id = useId();
  return (
    <>
      <p ref={textRef} id={id} className={cn("m-0 wrap-anywhere whitespace-pre-wrap", !expanded && "line-clamp-4")}>
        {text}
      </p>
      {(overflows || expanded) && (
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={expanded}
          aria-controls={id}
          data-no-tap
          className="mt-1 inline-flex min-h-8 items-center text-xs font-semibold text-gold underline underline-offset-4 hover:no-underline max-md:min-h-11"
        >
          {expanded ? t("Show less") : t("Show more")}
        </button>
      )}
    </>
  );
}
