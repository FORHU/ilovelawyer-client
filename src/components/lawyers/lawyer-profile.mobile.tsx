"use client";

import { useState } from "react";
import { directoryHref } from "./case-route";
import Link from "next/link";
import { ArrowLeft, Star } from "lucide-react";
import { BottomSheet } from "@/components/mobile/bottom-sheet";
import { Button } from "@/components/ui/button";
import { ScreenScroller } from "@/components/shell/pull-to-refresh";
import { Eyebrow } from "@/components/ui/misc";
import { cn } from "@/lib/cn";
import { formatDay, firstName } from "@/lib/format";
import { firstConsultationLabel, toneFor, type ClientLawyerProfile } from "@/lib/lawyers/marketplace";
import { KrRegistrationNote, AreaChip, LawyerAvatar, REGULATORS, Stars, VerifiedBadge, monthOf } from "./lawyer-parts";
import { RequestPanel } from "./request-panel";
import { useRequestCase } from "./use-request-case";

import { useSite } from "@/components/site/site-provider";
import { useT } from "@/components/site/language-provider";
/** A long bio folds to this many characters until "Read more". */
const BIO_FOLD = 260;
/** Reviews shown before "Show all". */
const REVIEWS_FOLD = 3;

function Section({ title, aside, children }: { title: string; aside?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-t border-line px-4 py-5">
      <div className="flex flex-col gap-0.5">
        <Eyebrow muted>{title}</Eyebrow>
        {aside && <span className="text-[12.5px] text-ink-2">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

/** The phone's lawyer profile: who they are and what a first call costs up top, the detail in
 * sections below, and Request always in reach in a bar at the bottom. */
export function LawyerProfileMobile({ lawyer }: { lawyer: ClientLawyerProfile }) {
  const requestCase = useRequestCase();
  const { requestedCase, theCase } = requestCase;
  const t = useT();
  const kr = useSite().code === "KR";
  // A link ending in #request wants the request open: here that is the sheet. This only mounts once
  // the lawyer has loaded in the browser, so the hash is there to read.
  const [requesting, setRequesting] = useState(() => typeof window !== "undefined" && window.location.hash === "#request");
  const [bioOpen, setBioOpen] = useState(false);
  const [allReviews, setAllReviews] = useState(false);

  const name = firstName(lawyer.name) ?? lawyer.name;
  const max = Math.max(...lawyer.ratingBreakdown, 1);
  const place = [lawyer.firmName ?? t("Independent lawyer"), lawyer.town].filter(Boolean).join(" · ");
  const bio = lawyer.bio.trim();
  const longBio = bio.length > BIO_FOLD;
  const reviews = allReviews ? lawyer.reviews : lawyer.reviews.slice(0, REVIEWS_FOLD);
  const credentials: [string, string][] = [
    [t("Regulator"), lawyer.regulator ? t(REGULATORS[lawyer.regulator] ?? lawyer.regulator) : "—"],
    [t("Registration no."), lawyer.registrationNumber ?? "—"],
    [t("Verified by ilovelawyer"), lawyer.verifiedAt ? formatDay(lawyer.verifiedAt) : "—"],
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ScreenScroller>
        <Link href={directoryHref(requestedCase)} data-no-tap className="flex min-h-11 items-center gap-1.5 px-4 text-[13px] font-medium">
          <ArrowLeft size={16} aria-hidden="true" /> {t("All lawyers")}
        </Link>

        <header className="flex flex-col gap-4 px-4 pb-5 pt-1">
          <div className="flex items-center gap-3.5">
            <LawyerAvatar lawyer={{ name: lawyer.name, tone: toneFor(lawyer.id), avatarUrl: lawyer.avatarUrl }} size={64} />
            <div className="flex min-w-0 flex-col gap-0.5">
              <h1 className="font-display text-[26px] leading-tight">{lawyer.name}</h1>
              <p className="text-[14px] leading-snug text-ink-2">{place}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-ink-2">
            {lawyer.regulator && <VerifiedBadge regulator={lawyer.regulator} verifiedAt={lawyer.verifiedAt} />}
            {lawyer.qualifiedJurisdictions.length > 0 && <span>{lawyer.qualifiedJurisdictions.join(", ")}</span>}
            {lawyer.languages.length > 0 && <span>{lawyer.languages.join(", ")}</span>}
          </div>
          {!kr && <dl className="grid grid-cols-2 divide-x divide-line rounded-card border border-line bg-subtle">
            <div className="flex flex-col gap-0.5 px-4 py-3">
              <dt className="text-[12px] text-ink-2">{t("Rating")}</dt>
              <dd className="flex items-center gap-1 text-[15px] font-semibold">
                {lawyer.rating === null ? (
                  <span className="text-[14px] font-normal text-ink-2">{t("No reviews yet")}</span>
                ) : (
                  <>
                    <Star size={14} className="fill-gold text-gold" aria-hidden="true" />
                    {lawyer.rating.toFixed(1)}
                    <span className="text-[12.5px] font-normal text-ink-2">({lawyer.reviewCount})</span>
                  </>
                )}
              </dd>
            </div>
            <div className="flex flex-col gap-0.5 px-4 py-3">
              <dt className="text-[12px] text-ink-2">{t("First consultation")}</dt>
              <dd className="text-[15px] font-semibold">{firstConsultationLabel(lawyer)}</dd>
            </div>
          </dl>}
          {!lawyer.available && <p className="text-[13px] font-medium text-ink-2">{t("Not taking new requests right now")}</p>}
        </header>

        <Section title={t("About")}>
          <p className={`whitespace-pre-line text-[15px] leading-[1.6] ${longBio && !bioOpen ? "line-clamp-5" : ""}`}>
            {bio || t("{name} hasn’t written about their practice yet.", { name })}
          </p>
          {longBio && (
            <button
              type="button"
              aria-expanded={bioOpen}
              onClick={() => setBioOpen((o) => !o)}
              data-no-tap
              className="flex min-h-11 items-center self-start text-[14px] font-medium text-gold"
            >
              {bioOpen ? t("Show less") : t("Read more")}
            </button>
          )}
          {lawyer.practiceAreas.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {lawyer.practiceAreas.map((a) => (
                <AreaChip key={a}>{a}</AreaChip>
              ))}
            </div>
          )}
        </Section>

        {!kr && <Section title={t("Fees")}>
          <p className="text-[14px] leading-[1.55] text-ink-2">{t("Agree any further fees directly with {name} before instructing them.", { name })}</p>
        </Section>}

        {!kr && <Section title={t("Reviews")} aside={t("From clients whose engagement has ended")}>
          {lawyer.rating === null ? (
            <p className="rounded-card border border-dashed border-line-input p-4 text-[14px] text-ink-2">{t("No reviews yet.")}</p>
          ) : (
            <>
              <div className="flex items-center gap-5 rounded-card border border-line p-4">
                <div className="flex flex-col items-center">
                  <span className="font-display text-[40px] leading-none">{lawyer.rating.toFixed(1)}</span>
                  <span className="text-[12.5px] text-ink-2">
                    {lawyer.reviewCount === 1 ? t("{n} review", { n: 1 }) : t("{n} reviews", { n: lawyer.reviewCount })}
                  </span>
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  {lawyer.ratingBreakdown.map((n, i) => (
                    <div key={i} className="flex items-center gap-2.5 text-xs text-ink-2">
                      <span className="w-2">{5 - i}</span>
                      <div className="h-1.5 flex-1 rounded-full bg-chip">
                        <div className="h-full rounded-full bg-gold" style={{ width: `${(n / max) * 100}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              {reviews.map((r, i) => (
                <div key={`${r.createdAt}-${i}`} className="flex flex-col gap-1 border-b border-line pb-4 last:border-b-0">
                  <div className="flex flex-wrap items-center gap-x-2 text-[12.5px] text-ink-2">
                    <Stars n={r.rating} /> · {t("Verified client")}{r.caseAreas.length > 0 && ` · ${r.caseAreas.join(", ")}`} · {monthOf(r.createdAt)}
                  </div>
                  <p className="whitespace-pre-line text-[14.5px] leading-[1.6]">{r.comment}</p>
                </div>
              ))}
              {lawyer.reviews.length > REVIEWS_FOLD && (
                <Button variant="soft" size="lg" className="w-full" onClick={() => setAllReviews((o) => !o)} aria-expanded={allReviews}>
                  {allReviews ? t("Show fewer reviews") : t("Show all {n} reviews", { n: lawyer.reviews.length })}
                </Button>
              )}
            </>
          )}
        </Section>}

        <Section title={t("Credentials")}>
          <dl className="overflow-hidden rounded-card border border-line">
            {credentials.map(([k, v]) => (
              <div key={k} className="flex items-baseline justify-between gap-4 border-b border-line px-4 py-3 last:border-b-0">
                <dt className="shrink-0 text-[13px] text-ink-2">{k}</dt>
                <dd className="text-right text-[14px] font-medium">{v}</dd>
              </div>
            ))}
          </dl>
        </Section>
      </ScreenScroller>

      {/* Always in reach: the screen above scrolls, this doesn't. */}
      <div className={cn("flex shrink-0 border-t border-line bg-surface px-4 py-3", kr ? "flex-col gap-2" : "items-center gap-3")}>
        {!kr && <div className="flex min-w-0 flex-col">
          <span className="text-[12px] text-ink-2">{t("First consultation")}</span>
          <span className="truncate text-[16px] font-semibold">{firstConsultationLabel(lawyer)}</span>
        </div>}
        {kr && <KrRegistrationNote />}
        {kr && theCase && (
          <div className="flex items-center gap-3 text-[14px]">
            <span className="min-w-0 truncate">{t("Case: {title}", { title: theCase.title })}</span>
            {/* A linked case stays bound to the request, so there is nothing to change. */}
            {!requestedCase && (
              <button
                type="button"
                aria-label={t("Change case")}
                aria-haspopup="dialog"
                onClick={() => setRequesting(true)}
                data-no-tap
                className="-my-2 flex min-h-11 shrink-0 items-center font-medium text-gold underline underline-offset-4"
              >
                {t("Change")}
              </button>
            )}
          </div>
        )}
        <Button variant="dark" size="xl" className={cn("!text-[14px]", kr ? "w-full shrink-0" : "ml-auto min-w-0 flex-1")} onClick={() => setRequesting(true)} data-no-tap>
          <span className="truncate">{t("Request {name}", { name: kr ? lawyer.name : name })}</span>
        </Button>
      </div>

      <BottomSheet open={requesting} onClose={() => setRequesting(false)} title={t("Request {name}", { name: lawyer.name })}>
        <div className="px-3 pb-2">
          <RequestPanel lawyer={lawyer} requestCase={requestCase} onLeave={() => setRequesting(false)} />
        </div>
      </BottomSheet>
    </div>
  );
}
