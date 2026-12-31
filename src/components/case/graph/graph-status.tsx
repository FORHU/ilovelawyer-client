"use client";

import { Check, FileUp, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useT } from "@/components/site/language-provider";
import type { GraphProgress, GraphStage } from "@/lib/documents/graph-progress";
import { CaseOrb } from "./graph-intro";

// What the Graph tab shows before there is a graph to draw: an empty state that points to the
// upload, and a loading screen that says which step the graph is on (read, connect, group).

const FRAME = "flex min-h-105 flex-1 flex-col items-center justify-center border-t border-line bg-subtle px-6 py-8 text-center";

/** A few dots joined by lines, drawn like the graph itself. */
function GraphMark({ live = false }: { live?: boolean }) {
  const dots = [
    [60, 20, 7],
    [22, 62, 5],
    [98, 58, 6],
    [44, 100, 5],
    [86, 102, 4],
  ] as const;
  const lines = [
    [0, 1],
    [0, 2],
    [1, 3],
    [2, 4],
    [3, 4],
    [0, 3],
  ] as const;
  return (
    <svg aria-hidden viewBox="0 0 120 120" className="size-28 text-ink-2">
      {lines.map(([a, b]) => (
        <line
          key={`${a}-${b}`}
          x1={dots[a][0]}
          y1={dots[a][1]}
          x2={dots[b][0]}
          y2={dots[b][1]}
          stroke="currentColor"
          strokeOpacity={live ? 0.35 : 0.25}
          strokeWidth={1.5}
          strokeDasharray={live ? undefined : "3 4"}
        />
      ))}
      {dots.map(([x, y, r], i) => (
        <circle
          key={i}
          cx={x}
          cy={y}
          r={r}
          className={live ? "fill-gold motion-safe:animate-pulse" : "fill-current opacity-40"}
          style={live ? { animationDelay: `${i * 220}ms` } : undefined}
        />
      ))}
    </svg>
  );
}

/** No documents yet: what the graph is for, and the way to the upload. */
export function GraphEmpty({ onUpload }: { onUpload?: () => void }) {
  const t = useT();
  return (
    <div className={FRAME}>
      <GraphMark />
      <h2 className="mt-5 text-lg font-semibold">{t("No documents in this case yet")}</h2>
      <p className="mt-1 max-w-sm text-ink-2">{t("Upload documents to see how they connect.")}</p>
      <p className="mt-1 max-w-sm text-sm text-ink-2">{t("Copies, versions, email threads and shared details are linked for you.")}</p>
      {onUpload && (
        <Button className="mt-5" onClick={onUpload}>
          <FileUp aria-hidden className="size-4" />
          {t("Upload documents")}
        </Button>
      )}
    </div>
  );
}

type BuildStep = "reading" | "connecting" | "grouping";
const STEPS: BuildStep[] = ["reading", "connecting", "grouping"];

function Step({ state, title, detail }: { state: "done" | "active" | "waiting"; title: string; detail?: string }) {
  return (
    <li className="flex items-start gap-3 text-left">
      <span
        aria-hidden
        className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border ${
          state === "done" ? "border-gold bg-gold text-surface" : state === "active" ? "border-gold text-gold" : "border-line-input text-ink-2"
        }`}
      >
        {state === "done" ? <Check className="size-3.5" /> : state === "active" ? <Loader2 className="size-3.5 motion-safe:animate-spin" /> : null}
      </span>
      <span>
        <span className={`block ${state === "waiting" ? "text-ink-2" : "font-medium"}`}>{title}</span>
        {detail && <span className="block text-sm text-ink-2">{detail}</span>}
      </span>
    </li>
  );
}

function useStepCopy(progress: GraphProgress) {
  const t = useT();
  const readable = progress.total - progress.failed;
  return {
    reading: {
      title: t("Reading your documents"),
      detail: t("{read} of {total} read", { read: String(progress.read), total: String(readable) }),
    },
    connecting: {
      title: t("Finding connections"),
      detail: t("{done} of {total} checked against the others", { done: String(progress.connected), total: String(progress.read) }),
    },
    grouping: { title: t("Grouping related documents"), detail: undefined },
  } satisfies Record<BuildStep, { title: string; detail?: string }>;
}

function stepState(step: BuildStep, current: GraphStage): "done" | "active" | "waiting" {
  const at = STEPS.indexOf(current as BuildStep);
  const index = STEPS.indexOf(step);
  if (current === "done" || index < at) return "done";
  return index === at ? "active" : "waiting";
}

/** The whole tab while there's nothing to draw yet: the three steps and how far each has got. */
export function GraphBuilding({ progress }: { progress: GraphProgress }) {
  const t = useT();
  const copy = useStepCopy(progress);
  const percent = Math.round(progress.fraction * 100);
  return (
    <div className={FRAME} aria-busy>
      <CaseOrb live size={150} />
      <h2 className="mt-5 text-lg font-semibold">{t("Building your document graph")}</h2>
      <p className="mt-1 max-w-sm text-ink-2">{t("We read each document, link it to the ones it belongs with, then group them.")}</p>
      <div className="mt-6 w-full max-w-xs">
        <div
          role="progressbar"
          aria-label={t("Building your document graph")}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className="h-1.5 overflow-hidden rounded-full bg-line"
        >
          <div className="h-full rounded-full bg-gold transition-[width] duration-500" style={{ width: `${Math.max(4, percent)}%` }} />
        </div>
        <ol className="mt-5 space-y-3" aria-live="polite">
          {STEPS.map((step) => (
            <Step key={step} state={stepState(step, progress.stage)} title={copy[step].title} detail={copy[step].detail} />
          ))}
        </ol>
        {progress.failed > 0 && (
          <p className="mt-4 text-sm text-ink-2">{t("{count} couldn't be read and won't appear in the graph.", { count: String(progress.failed) })}</p>
        )}
      </div>
      <p className="mt-6 max-w-sm text-xs text-ink-2">{t("This can take a minute or two. You can leave this page: the graph keeps building.")}</p>
    </div>
  );
}

/** Over a graph that's already drawn while more documents join it: a small card at the bottom. */
export function GraphBuildingBadge({ progress }: { progress: GraphProgress }) {
  const copy = useStepCopy(progress);
  if (!STEPS.includes(progress.stage as BuildStep)) return null;
  const step = copy[progress.stage as BuildStep];
  return (
    <div
      role="status"
      className="pointer-events-none absolute bottom-3 left-1/2 z-10 flex max-w-[calc(100%-8rem)] -translate-x-1/2 items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 text-sm shadow-sm"
    >
      <Loader2 aria-hidden className="size-4 shrink-0 text-gold motion-safe:animate-spin" />
      <span className="truncate">
        {step.title}
        {step.detail && <span className="text-ink-2"> · {step.detail}</span>}
      </span>
    </div>
  );
}
