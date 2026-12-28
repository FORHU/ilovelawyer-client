import { ConsultationChecklist } from "./consultation-checklist";
import { SiteFooter, SiteHeader } from "./site-frame";
import { StartCaseLink } from "./visitor-links";
import type { SiteLandingCopy } from "@/lib/marketing/site-landing";

/** The landing page of a site whose lawyers and AI chat aren't open yet (PH, KR): what works there
 * today, and what's coming. A server component; the copy comes from lib/marketing/site-landing.ts. */
export function SiteLanding({ copy }: { copy: SiteLandingCopy }) {
  return (
    <div lang={copy.lang} className="flex min-h-svh flex-col">
      <SiteHeader copy={copy} />

      <main className="mx-auto flex w-full max-w-[1100px] flex-1 flex-col gap-16 px-4 pb-20 pt-16 md:px-8 md:pt-28">
        <section className="flex max-w-[720px] flex-col items-start gap-6">
          <span className="font-landing-mono text-[12px] uppercase tracking-[1.5px] text-(--muted)">{copy.eyebrow}</span>
          <h1 className="font-display text-[44px] leading-[1.05] tracking-[-0.03em] md:text-[72px]">
            {copy.headline[0]}
            <br />
            <span className="font-caslon-italic">{copy.headline[1]}</span>
          </h1>
          <p className="max-w-[540px] text-pretty text-[17px] leading-normal text-(--muted)">{copy.sub}</p>
          <StartCaseLink data-btn className="inline-flex min-h-[50px] items-center rounded-full bg-(--ink) px-[26px] py-3.5 text-[16px] font-medium text-(--bg)! transition-opacity duration-160 hover:opacity-85">
            {copy.start}
          </StartCaseLink>
          <a href="#consultation-checklist" className="underline! underline-offset-4">{copy.checklist.link}</a>
        </section>

        <ConsultationChecklist copy={copy.checklist} />

        <section className="grid gap-4 md:grid-cols-3">
          {copy.features.map((f) => (
            <div key={f.title} className="flex flex-col gap-3 rounded-2xl border border-(--line) bg-(--surface) p-6">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[18px] font-semibold">{f.title}</h2>
                {f.soon && <span className="rounded-full border border-(--line) px-2.5 py-0.5 text-[12px] text-(--muted)">{copy.soon}</span>}
              </div>
              <p className="text-[15px] leading-[1.55] text-(--muted)">{f.body}</p>
            </div>
          ))}
        </section>
      </main>

      <SiteFooter copy={copy} />
    </div>
  );
}
