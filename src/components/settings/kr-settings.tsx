"use client";

import Link from "next/link";
import { ArrowLeft, ChevronRight, FileText, Languages, Monitor, ShieldCheck, UserRound, LogOut } from "lucide-react";
import { useDevice } from "@/components/device/device-provider";
import { useT } from "@/components/site/language-provider";
import { Avatar, initialsOf } from "@/components/ui/misc";
import { useSession } from "@/lib/auth/session";
import { cn } from "@/lib/cn";
import { msg } from "@/lib/i18n/msg";
import { SettingsContent, type Section } from "./settings-content";

const groups = [
  { title: msg("Preferences"), entries: [
    { slug: "profile", label: msg("Profile"), icon: UserRound },
    { slug: "language", label: msg("Language"), icon: Languages },
    { slug: "appearance", label: msg("Appearance"), icon: Monitor },
  ] },
  { title: msg("Privacy & terms"), entries: [
    { slug: "ai-use", label: msg("AI use"), icon: ShieldCheck },
    { slug: "terms", label: msg("Terms & privacy"), icon: FileText },
  ] },
  { title: msg("Account access"), entries: [
    { slug: "account", label: msg("Account"), icon: LogOut },
  ] },
] as const;

function Profile() {
  const user = useSession((state) => state.user);
  const t = useT();
  if (!user) return null;
  const name = user.name?.trim() || user.username;
  return (
    <div className="flex items-start gap-4 rounded-card border border-line bg-surface p-5">
      <Avatar size={44} initials={initialsOf(name)} />
      <dl className="min-w-0 space-y-3">
        <div><dt className="text-sm text-ink-2">{t("Name")}</dt><dd className="break-words font-semibold">{name}</dd></div>
        <div><dt className="text-sm text-ink-2">{t("Email Address")}</dt><dd className="break-all">{user.email}</dd></div>
      </dl>
    </div>
  );
}

function Terms() {
  const t = useT();
  return (
    <div className="divide-y divide-line rounded-card border border-line bg-surface">
      {[{ path: "/terms", label: msg("Terms of Service") }, { path: "/privacy", label: msg("Read the Privacy Policy") }].map(({ path, label }) => (
        <Link key={path} href={path} className="flex min-h-12 items-center justify-between gap-3 rounded-input px-5 py-3 font-medium text-ink hover:bg-chip">
          {t(label)}<ChevronRight size={17} aria-hidden />
        </Link>
      ))}
    </div>
  );
}

export function KrSettings({ section }: { section?: Section }) {
  const t = useT();
  const mobile = useDevice() === "mobile";
  const available = groups.some(({ entries }) => entries.some(({ slug }) => slug === section?.slug));
  const selected = available ? section : mobile ? undefined : groups[0].entries[0];
  return (
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
      <div className="mx-auto w-full max-w-[1024px] px-4 py-6 md:px-10 md:py-9">
        {mobile && selected ? (
          <Link href="/settings" className="mb-3 inline-flex min-h-11 items-center gap-2 text-sm text-ink-2 hover:text-ink">
            <ArrowLeft size={16} aria-hidden />{t("Back to Settings")}
          </Link>
        ) : <h1 className="mb-6 font-display text-[34px] leading-tight">{t("Settings")}</h1>}
        <div className={cn(!mobile && "grid grid-cols-[minmax(155px,216px)_minmax(0,680px)] items-start gap-8")}>
          {(!mobile || !selected) && (
            <nav aria-label={t("Settings")} className="space-y-5">
              {groups.map(({ title, entries }) => (
                <div key={title}>
                  <h2 className="mb-1.5 px-3 text-xs font-semibold text-ink-2">{t(title)}</h2>
                  <ul className={cn(mobile && "divide-y divide-line rounded-card border border-line bg-surface")}>
                    {entries.map(({ slug, label, icon: Icon }) => (
                      <li key={slug}>
                        <Link href={`/settings?section=${slug}`} replace={!mobile} aria-current={selected?.slug === slug ? "page" : undefined}
                          className={cn("flex min-h-11 items-center gap-3 rounded-input px-3 py-2.5 text-sm text-ink hover:bg-chip focus-visible:outline-2 focus-visible:outline-gold", selected?.slug === slug && "bg-chip font-semibold")}>
                          <Icon size={17} strokeWidth={1.6} aria-hidden />{t(label)}
                          {mobile && <ChevronRight size={16} aria-hidden className="ml-auto text-muted" />}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </nav>
          )}
          {selected && <section aria-label={t(selected.label)} className="min-w-0">
            {mobile ? <h1 className="mb-4 font-display text-[28px]">{t(selected.label)}</h1>
              : <h2 className="mb-4 font-display text-[26px]">{t(selected.label)}</h2>}
            {selected.slug === "profile" ? <Profile /> : selected.slug === "terms" ? <Terms /> : <SettingsContent section={selected} />}
          </section>}
        </div>
      </div>
    </div>
  );
}
