"use client";

import Link from "next/link";
import { ChevronRight, FileText, Languages, Mail, MessageSquare, Monitor, ShieldCheck, UserRound, LogOut, type LucideIcon } from "lucide-react";
import { useDevice } from "@/components/device/device-provider";
import { useT } from "@/components/site/language-provider";
import { useSite } from "@/components/site/site-provider";
import { cn } from "@/lib/cn";
import { SITE_LANGS } from "@/lib/i18n/language";
import { msg } from "@/lib/i18n/msg";
import { COMPLAINT_LABEL } from "@/lib/support/privacy-complaint";
import type { TenantCode } from "@/lib/tenant/client-tenant";
import { SettingsContent } from "./settings-content";
import { SettingsDesktop } from "./settings.desktop";
import { SettingsMobile } from "./settings.mobile";

export type SectionSlug = "profile" | "language" | "appearance" | "ai-use" | "legal" | "terms" | "connected-accounts" | "account";
type Entry = { slug: SectionSlug; label: string; icon: LucideIcon };

function groupsFor(site: TenantCode) {
  const preferences: Entry[] = [{ slug: "profile", label: msg("Profile"), icon: UserRound }];
  if (SITE_LANGS[site].length > 1) preferences.push({ slug: "language", label: msg("Language"), icon: Languages });
  preferences.push({ slug: "appearance", label: msg("Appearance"), icon: Monitor });

  // Existing Support links and bookmarks use `terms` for the UK/PH complaint form.
  const privacy: Entry[] = [
    { slug: "ai-use", label: msg("AI use"), icon: ShieldCheck },
    { slug: site === "KR" ? "terms" : "legal", label: msg("Terms & privacy"), icon: FileText },
  ];
  const access: Entry[] = [];
  if (site !== "KR") {
    privacy.push({ slug: "terms", label: COMPLAINT_LABEL[site], icon: MessageSquare });
    access.push({ slug: "connected-accounts", label: msg("Connected accounts"), icon: Mail });
  }
  access.push({ slug: "account", label: msg("Account"), icon: LogOut });
  return [
    { title: msg("Preferences"), entries: preferences },
    { title: msg("Privacy & terms"), entries: privacy },
    { title: msg("Account access"), entries: access },
  ];
}

export function ClientSettings({ section }: { section: string | null }) {
  const t = useT();
  const mobile = useDevice() === "mobile";
  const groups = groupsFor(useSite().code);
  const selected = groups.flatMap(({ entries }) => entries).find(({ slug }) => slug === section)
    ?? (mobile ? undefined : groups[0].entries[0]);
  const menu = (
    <nav aria-label={t("Settings")} className="space-y-5">
      {groups.map(({ title, entries }) => (
        <div key={title}>
          <h2 className="mb-1.5 px-3 text-xs font-semibold text-ink-2">{t(title)}</h2>
          <ul className={cn(mobile && "divide-y divide-line rounded-card border border-line bg-surface")}>
            {entries.map(({ slug, label, icon: Icon }) => (
              <li key={slug}>
                <Link href={`/settings?section=${slug}`} replace={!mobile} aria-current={selected?.slug === slug ? "page" : undefined}
                  className={cn("flex min-h-11 items-center gap-3 rounded-input px-3 py-2.5 text-sm text-ink no-underline hover:bg-chip hover:text-ink focus-visible:outline-2 focus-visible:outline-gold", selected?.slug === slug && "bg-chip font-semibold")}>
                  <Icon size={17} strokeWidth={1.6} aria-hidden className="shrink-0" />{t(label)}
                  {mobile && <ChevronRight size={16} aria-hidden className="ml-auto shrink-0 text-muted" />}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
  const label = selected ? t(selected.label) : undefined;
  const content = selected ? <SettingsContent slug={selected.slug} /> : null;
  return mobile ? <SettingsMobile menu={menu} label={label}>{content}</SettingsMobile>
    : <SettingsDesktop menu={menu} label={label}>{content}</SettingsDesktop>;
}
