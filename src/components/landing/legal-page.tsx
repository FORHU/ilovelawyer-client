"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { returnFromLegal } from "@/lib/marketing/legal-return";
import { Responsive } from "@/components/device/responsive";
import { ThemeSegmented } from "@/components/site/theme-toggle";
import { LanguageButton, LanguageSegmented } from "@/components/site/language-toggle";
import { DISCLAIMER, legalSectionId, type LegalSection } from "@/lib/marketing/copy";
import { landingContentFor } from "@/lib/marketing/content";
import { siteLandingCopy } from "@/lib/marketing/site-landing";
import { CopyText } from "./copy-text";
import { SiteFooter, SiteHeader } from "./site-frame";
import { AccountLink, StartCaseLink } from "./visitor-links";
import { SocialLinks } from "./social-links";
import { useLanguage, useT } from "@/components/site/language-provider";
import { useSite } from "@/components/site/site-provider";

const LABEL = "font-landing-mono text-[11px] uppercase tracking-widest text-(--band-ink)/70";

function Contents({ sections, onPick }: { sections: LegalSection[]; onPick?: () => void }) {
  return (
    <ol id="legal-contents" className="m-0 flex list-none flex-col gap-0.5 p-0">
      {sections.map((s, i) => (
        <li key={s.title}>
          <a href={`#${legalSectionId(s.title, i)}`} onClick={onPick} className="block py-[7px] text-[14px] leading-[1.35] text-(--band-ink)/82">
            {s.title}
          </a>
        </li>
      ))}
    </ol>
  );
}

function ContentsDesktop({ sections }: { sections: LegalSection[] }) {
  const t = useT();
  return (
    <aside className="sticky top-24">
      <nav aria-label={t("Contents")} className="flex flex-col gap-3.5 rounded-[18px] border border-(--band-ink)/12 p-[18px]">
        <span className={LABEL}>{t("Contents")}</span>
        <Contents sections={sections} />
      </nav>
    </aside>
  );
}

function ContentsMobile({ sections }: { sections: LegalSection[] }) {
  const [open, setOpen] = useState(false);
  const t = useT();
  return (
    <aside>
      <nav aria-label={t("Contents")} className="flex flex-col gap-3.5 rounded-[18px] border border-(--band-ink)/12 p-[18px]">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls="legal-contents"
          className="flex min-h-11 w-full items-center justify-between border-0 bg-transparent p-0 text-[16px] font-medium text-inherit"
        >
          <span>{t("Contents")}</span>
          <span aria-hidden className="text-[18px]">
            {open ? "−" : "+"}
          </span>
        </button>
        {open && <Contents sections={sections} onPick={() => setOpen(false)} />}
      </nav>
    </aside>
  );
}

/** The Terms, Privacy and Refunds pages. `updated` may hold a [placeholder] until the date is set.
 * Each has a "Go back" button to the previous page on this site (returnFromLegal), or home. */
export function LegalPage({ title, updated, sections }: { title: string; updated: string; sections: LegalSection[] }) {
  const router = useRouter();
  const t = useT();
  const { lang } = useLanguage();
  const site = useSite();
  // PH's own header and footer, the same as on its landing.
  const own = siteLandingCopy(site.code, lang);
  // The UK disclaimer speaks of the AI and a solicitor. Korea's pages repeat its landing's AI notice, in
  // the page's language.
  const disclaimer = site.code === "KR" ? landingContentFor("KR", lang).footer.disclaimer : DISCLAIMER;
  return (
    <div className="flex min-h-svh flex-col bg-(--band) text-(--band-ink)" style={{ backgroundImage: "radial-gradient(50% 30% at 85% 0%, rgba(201,154,46,.14) 0%, rgba(0,0,0,0) 70%)" }}>
      {own ? (
        // On a narrow phone it takes two rows: too much to keep on screen, or for a contents link to clear.
        <SiteHeader copy={own} className="top-0 z-20 md:sticky border-b border-(--line) bg-(--band)/82 backdrop-blur-[14px]" />
      ) : (
        <header className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-(--band-ink)/10 bg-(--band)/82 px-4 py-3.5 backdrop-blur-[14px] md:px-8">
          <Link href="/" className="font-display text-[20px] tracking-[-0.02em]">
            ilovelawyer
          </Link>
          <div className="flex items-center gap-2">
            {/* The language switch shows only on a site with two languages (KR); the page re-renders in
                the chosen one, as the landing's does. */}
            <Responsive
              desktop={
                <>
                  <LanguageSegmented tone="band" size="md" />
                  <ThemeSegmented tone="band" size="md" className="mr-1" />
                  <AccountLink
                    signIn={t("Sign in")}
                    myCases={t("My cases")}
                    data-btn
                    className="inline-flex h-9 items-center whitespace-nowrap rounded-full border border-(--band-ink)/70 px-4 text-[14px]"
                  />
                </>
              }
              mobile={
                <>
                  <LanguageButton className="text-(--band-ink)/80! active:bg-(--band-ink)/8!" />
                  <ThemeSegmented tone="band" size="md" />
                </>
              }
            />
            <StartCaseLink data-btn className="inline-flex h-9 items-center whitespace-nowrap rounded-full bg-(--band-ink) px-4 text-[14px] font-medium text-(--band)!">
              {t("Start your case")}
            </StartCaseLink>
          </div>
        </header>
      )}

      <main className="mx-auto w-full max-w-[1180px] flex-1 px-4 pb-[120px] pt-[72px] md:px-8">
        <div className="mb-12 flex flex-col gap-[18px] border-b border-(--band-ink)/12 pb-12">
          <button type="button" onClick={() => returnFromLegal((href) => router.replace(href))} className="inline-flex min-h-11 w-fit items-center gap-2 rounded-full border border-(--band-ink)/40 px-4 text-sm">
            <ArrowLeft size={16} aria-hidden />{t("Go back")}
          </button>
          <span className={LABEL}>{t("Legal")}</span>
          <h1 className="font-archivo m-0 text-[clamp(48px,8vw,112px)] font-[250] leading-[0.95] tracking-[-0.045em]">{title}</h1>
          <p className="m-0 text-[15px] text-(--band-ink)/78">
            <CopyText text={updated} />
          </p>
        </div>

        <Responsive
          desktop={
            <div className="grid grid-cols-[240px_minmax(0,1fr)] items-start gap-[72px]">
              <ContentsDesktop sections={sections} />
              <LegalArticle sections={sections} />
            </div>
          }
          mobile={
            <div className="flex flex-col gap-8">
              <ContentsMobile sections={sections} />
              <LegalArticle sections={sections} />
            </div>
          }
        />
      </main>

      {own ? (
        <SiteFooter copy={own} />
      ) : (
        <footer className="border-t border-(--band-ink)/12 p-8 max-md:px-4">
          <div className="mx-auto flex max-w-[1180px] flex-wrap items-center justify-between gap-4 text-[14px] text-(--band-ink)/74">
            <span>{disclaimer}</span>
            <nav aria-label={t("Legal")} className="flex gap-5">
              <Link href="/terms">{t("Terms")}</Link>
              <Link href="/privacy">{t("Privacy")}</Link>
              <Link href="/refunds">{t("Refunds")}</Link>
            </nav>
            <SocialLinks className="-mx-2.5" />
          </div>
        </footer>
      )}
    </div>
  );
}

function LegalArticle({ sections }: { sections: LegalSection[] }) {
  return (
    <article className="flex max-w-[68ch] flex-col gap-12 text-[17px] leading-[1.7] text-(--band-ink)/88">
      {sections.map((s, i) => (
        <section key={s.title} id={legalSectionId(s.title, i)} className="flex scroll-mt-24 flex-col gap-3.5">
          <h2 className="font-archivo m-0 text-balance text-[28px] font-normal leading-[1.15] tracking-[-0.02em] text-(--band-ink)">{s.title}</h2>
          {s.blocks.map((block, b) =>
            Array.isArray(block) ? (
              <ul key={b} className="m-0 flex list-disc flex-col gap-2 pl-[1.2em]">
                {block.map((item) => (
                  <li key={item} className="text-pretty pl-1">
                    <CopyText text={item} />
                  </li>
                ))}
              </ul>
            ) : (
              <p key={b} className="m-0 text-pretty">
                <CopyText text={block} />
              </p>
            ),
          )}
          {s.table && (
            <table className="w-full border-collapse text-left text-base">
              <thead><tr>{s.table.headings.map((heading) => (
                <th key={heading} scope="col" className="border-b p-2">{heading}</th>
              ))}</tr></thead>
              <tbody>{s.table.rows.map(([name, purpose]) => (
                <tr key={name}>
                  <th scope="row" className="border-b p-2 align-top font-medium">{name}</th>
                  <td className="border-b p-2">{purpose}</td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </section>
      ))}
    </article>
  );
}
