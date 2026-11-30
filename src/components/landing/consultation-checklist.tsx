import type { ConsultationChecklistCopy } from "@/lib/marketing/content/types";

export function ConsultationChecklist({ copy }: { copy: ConsultationChecklistCopy }) {
  return (
    <section id="consultation-checklist" aria-labelledby="consultation-heading" className="relative z-1 scroll-mt-20 bg-(--bg) py-12 text-(--ink) md:py-16">
      <div className="mx-auto max-w-[1100px]">
        <h2 id="consultation-heading" className="font-display max-w-[760px] text-[32px] leading-tight tracking-[-0.03em] md:text-[48px]">
          {copy.heading}
        </h2>
        <ul className="mt-8 grid list-none gap-6 p-0 md:grid-cols-3">
          {copy.items.map((item) => (
            <li key={item.title} className="border-t border-(--line) pt-4">
              <h3 className="text-[18px] font-semibold">{item.title}</h3>
              <p className="mt-2 text-[16px] leading-relaxed text-(--muted)">{item.body}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
