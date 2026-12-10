"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { FileAudio, FileImage, FileSpreadsheet, FileText, Mail, MessageSquare, type LucideIcon } from "lucide-react";
import { useT } from "@/components/site/language-provider";

// The case graph's orb: a soft, breathing blob that file icons fly into while documents are read.
// The loading screen shows it while the graph is built; the intro shows it once as the graph opens,
// then lifts away while the dots grow in behind it. Motion stops for anyone who asks for less.

const SOURCES: { icon: LucideIcon; dx: number; dy: number; delay: number; color: string }[] = [
  { icon: FileText, dx: -170, dy: -90, delay: 0, color: "#4e79a7" },
  { icon: Mail, dx: 160, dy: -110, delay: 380, color: "#e8853b" },
  { icon: FileImage, dx: 190, dy: 70, delay: 760, color: "#59a14f" },
  { icon: MessageSquare, dx: -150, dy: 120, delay: 1140, color: "#a173a0" },
  { icon: FileSpreadsheet, dx: 20, dy: -170, delay: 1520, color: "#5fa8a3" },
  { icon: FileAudio, dx: -10, dy: 170, delay: 1900, color: "#d65a5c" },
];

/** The orb; `live` draws the file icons flying into it. */
export function CaseOrb({ live, size = 176 }: { live: boolean; size?: number }) {
  return (
    <div aria-hidden className="relative grid place-items-center" style={{ width: size, height: size }}>
      <div
        className="graph-orb size-full"
        style={{
          background:
            "radial-gradient(circle at 34% 28%, color-mix(in srgb, var(--color-surface) 95%, transparent) 0, transparent 38%), radial-gradient(circle at 62% 70%, color-mix(in srgb, var(--color-gold) 70%, transparent), transparent 58%), radial-gradient(circle at 30% 72%, rgba(232,170,180,.6), transparent 55%), var(--color-line)",
          boxShadow: "inset 0 -20px 40px rgba(0,0,0,.08), 0 40px 80px -40px rgba(0,0,0,.35)",
        }}
      />
      {live &&
        SOURCES.map(({ icon: Icon, dx, dy, delay, color }, i) => (
          <span
            key={i}
            className="graph-fly absolute left-1/2 top-1/2 -ml-5 -mt-5 grid size-10 place-items-center rounded-full bg-surface shadow-[0_8px_20px_-8px_rgba(0,0,0,0.35)]"
            style={{ "--dx": `${(dx * size) / 300}px`, "--dy": `${(dy * size) / 300}px`, animationDelay: `${delay}ms`, color } as CSSProperties}
          >
            <Icon className="size-5" />
          </span>
        ))}
    </div>
  );
}

const INTRO_MS = 1500;
const OUT_MS = 450;

/** Laid over the canvas the first time a case's graph opens: the orb reading the documents, then
 * gone. Never in the way: it takes no clicks, and it ends on its own. */
export function GraphIntro({ count, onDone }: { count: number; onDone: () => void }) {
  const t = useT();
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    const out = setTimeout(() => setLeaving(true), INTRO_MS);
    const done = setTimeout(onDone, INTRO_MS + OUT_MS);
    return () => {
      clearTimeout(out);
      clearTimeout(done);
    };
  }, [onDone]);
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-30 grid place-items-center">
      <div className={`flex flex-col items-center gap-5 ${leaving ? "graph-intro-out" : ""}`}>
        <CaseOrb live size={220} />
        <div className="motion-rise flex flex-col items-center gap-1 rounded-xl bg-subtle/70 px-4 py-2 backdrop-blur-sm">
          <span className="text-xl font-semibold">{t("Reading your case")}</span>
          <span className="text-sm text-ink-2">{count === 1 ? t("1 document") : t("{count} documents", { count: String(count) })}</span>
        </div>
      </div>
    </div>
  );
}
