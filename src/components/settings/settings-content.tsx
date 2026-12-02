"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Avatar, initialsOf } from "@/components/ui/misc";
import type { SectionSlug } from "./client-settings";
import { PrivacyComplaintForm } from "./privacy-complaint-form";
import { Button } from "@/components/ui/button";
import { ErrorBox } from "@/components/ui/banner";
import { ConnectGmailButton } from "@/components/gmail/connect-gmail-button";
import { SensitiveInfoPoints } from "@/components/consent/sensitive-info-modal";
import { useLogoutMutation } from "@/lib/auth/mutations";
import { useSession } from "@/lib/auth/session";
import { KrAiChoices } from "@/components/consent/kr-ai-choices";
import { useSensitiveInfoStatus, useSetSensitiveInfoMutation } from "@/lib/consent/sensitive-info";
import { useDisconnectGmailMutation } from "@/lib/gmail/queries";
import { setLanguage, useLanguage, useT } from "@/components/site/language-provider";
import { useSite } from "@/components/site/site-provider";
import { RadioCard } from "@/components/ui/radio-card";
import { LANG_LABELS } from "@/lib/i18n/translate";
import { msg } from "@/lib/i18n/msg";
import { THEME_CHOICES, useTheme, useThemeChoice } from "@/lib/theme";
import { ACCOUNT_CLOSURE_NOTICE, DELETE_ACCOUNT_FLOW_ID } from "@/lib/support/deletion-flow";
import { useSupport } from "@/lib/support/store";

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

/** The site's languages (lib/i18n/language.ts), each named in itself. The choice is kept in a cookie
 * for this site, so the next visit opens in it too. */
function LanguageTab() {
  const { lang, offered, t } = useLanguage();
  return (
    <section className="flex flex-col gap-3 rounded-card border border-line bg-surface px-6 py-5">
      <div className="flex flex-col gap-0.5">
        <h2 className="text-[15px] font-semibold">{t("Language")}</h2>
        <p className="text-sm text-ink-2">{t("The language ilovelawyer shows on this device.")}</p>
      </div>
      <div className="flex flex-col gap-2" role="radiogroup" aria-label={t("Language")}>
        {offered.map((l) => (
          <RadioCard key={l} compact selected={lang === l} onSelect={() => setLanguage(l)} title={LANG_LABELS[l]} />
        ))}
      </div>
    </section>
  );
}

/** Light, dark, or whatever the device uses (lib/theme.ts). Kept on this device, like the header's
 * toggle, which sets the same choice. */
function AppearanceTab() {
  const setChoice = useTheme((s) => s.setChoice);
  const choice = useThemeChoice();
  const t = useT();
  return (
    <section className="flex flex-col gap-3 rounded-card border border-line bg-surface px-6 py-5">
      <div className="flex flex-col gap-0.5">
        <h2 className="text-[15px] font-semibold">{t("Appearance")}</h2>
        <p className="text-sm text-ink-2">{t("How ilovelawyer looks on this device.")}</p>
      </div>
      <div className="flex flex-col gap-2" role="radiogroup" aria-label={t("Appearance")}>
        {THEME_CHOICES.map(({ value, label }) => (
          <RadioCard key={value} compact selected={choice === value} onSelect={() => setChoice(value)} title={t(label)} />
        ))}
      </div>
    </section>
  );
}

function AccountTab() {
  const logout = useLogoutMutation();
  const t = useT();
  const site = useSite().code;
  const canClose = site === "PH";
  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-surface px-6 py-5">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-[15px] font-semibold">{t("Sign out")}</h2>
          <p className="text-sm text-ink-2">{t("Ends your session on this device.")}</p>
        </div>
        <Button variant="soft" size="md" disabled={logout.isPending} onClick={() => logout.mutate()}>
          {logout.isPending ? t("Signing out…") : t("Sign out")}
        </Button>
      </section>
      <section className="flex flex-col items-start gap-3 rounded-card border border-error-line bg-surface px-6 py-5">
        <h2 className="text-[15px] font-semibold text-error-ink">{t("Close your account")}</h2>
        <p className="text-sm leading-[1.6] text-ink-2">
          {canClose
            ? t(ACCOUNT_CLOSURE_NOTICE)
            : t("Self-service account closure is currently unavailable. Contact support for help with your account.")}
        </p>
        {!canClose ? (
          <Button variant="soft" size="md" onClick={() => useSupport.getState().openSupport({ audience: "SIGNED_IN" })}>
            {t("Contact support")}
          </Button>
        ) : <Button
          variant="danger"
          size="md"
          onClick={() => useSupport.getState().openSupport({ audience: "SIGNED_IN", startFlowId: DELETE_ACCOUNT_FLOW_ID })}
        >
          {t("Close account…")}
        </Button>}
      </section>
    </div>
  );
}

/** The client's agreement to the AI reading sensitive information in their cases (#173): what it
 * covers, and a switch to give or withdraw it. Withdrawing stops the AI reading the case from then
 * on (it can still be created, and documents still uploaded), so it asks first; agreeing again
 * needs no warning. */
function AiUseTab() {
  const status = useSensitiveInfoStatus();
  const set = useSetSensitiveInfoMutation();
  const [confirming, setConfirming] = useState(false);
  const t = useT();
  const on = status === "granted";
  if (useSite().code === "KR") return <KrAiChoices source="settings" />;

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-4 rounded-card border border-line bg-surface px-6 py-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-col gap-0.5">
            <h2 className="text-[15px] font-semibold">{t("Sensitive information")}</h2>
            <p className="text-sm leading-[1.6] text-ink-2">
              {on
                ? t("You’ve agreed. The AI can read your messages and documents, including any sensitive information in them.")
                : status === "withdrawn"
                  ? t("You haven’t agreed. The AI doesn’t read your messages or documents, so the chat isn’t available.")
                  : t("You haven’t answered yet. We’ll ask before the AI first reads your case.")}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={on}
            aria-label={t("Sensitive information")}
            disabled={status === undefined || set.isPending}
            onClick={() => {
              set.reset();
              if (on) setConfirming(true);
              else set.mutate({ granted: true, source: "settings" });
            }}
            className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-60 ${on ? "bg-gold" : "bg-line-input"}`}
          >
            <span className={`absolute left-0 top-0.5 size-5 rounded-full bg-surface shadow transition-transform ${on ? "translate-x-[22px]" : "translate-x-0.5"}`} />
          </button>
        </div>
        {confirming && (
          <div className="flex flex-col gap-3 rounded-input border border-line bg-subtle px-4 py-3.5">
            <p className="text-sm text-ink">
              {t("Withdraw your agreement? The AI will stop reading your messages and documents, so the chat won’t be available until you agree again. Your cases and documents stay as they are.")}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="danger"
                size="sm"
                disabled={set.isPending}
                onClick={() => set.mutate({ granted: false, source: "settings" }, { onSuccess: () => setConfirming(false) })}
              >
                {set.isPending ? t("Saving…") : t("Withdraw my agreement")}
              </Button>
              <Button variant="soft" size="sm" disabled={set.isPending} onClick={() => setConfirming(false)}>
                {t("Keep my agreement")}
              </Button>
            </div>
          </div>
        )}
        {set.isError && <ErrorBox message={t("Couldn’t save your answer. Try again.")} />}
        <SensitiveInfoPoints />
      </section>
    </div>
  );
}

/** Gmail for email import (EPIC #982): connect, see which inbox, disconnect. Disconnecting
 * revokes our access at Google; documents already added to a case stay there. */
function ConnectedAccountsTab() {
  const connected = useSession((s) => !!s.user?.gmailConnected);
  const gmailEmail = useSession((s) => s.user?.gmailEmail);
  const disconnect = useDisconnectGmailMutation();
  const [confirming, setConfirming] = useState(false);
  const t = useT();

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-4 rounded-card border border-line bg-surface px-6 py-5">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-[15px] font-semibold">Gmail</h2>
          <p className="text-sm leading-[1.6] text-ink-2">
            {connected
              ? t("Connected as {email}. You can search it from a case’s Documents tab.", { email: gmailEmail ?? t("your Gmail account") })
              : t("Find emails and attachments for your case without forwarding them.")}
          </p>
        </div>
        {!connected ? (
          <ConnectGmailButton />
        ) : confirming ? (
          <div className="flex flex-col gap-3 rounded-input border border-line bg-subtle px-4 py-3.5">
            <p className="text-sm text-ink">
              {t("Disconnect Gmail? This ends our access and withdraws your consent to read your Gmail. You can connect again at any time. Anything already added to a case stays there.")}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="danger"
                size="sm"
                disabled={disconnect.isPending}
                onClick={() => disconnect.mutate(undefined, { onSuccess: () => setConfirming(false) })}
              >
                {disconnect.isPending ? t("Disconnecting…") : t("Disconnect")}
              </Button>
              <Button variant="soft" size="sm" disabled={disconnect.isPending} onClick={() => setConfirming(false)}>
                {t("Keep connected")}
              </Button>
            </div>
          </div>
        ) : (
          <Button variant="soft" size="md" className="self-start" onClick={() => setConfirming(true)}>
            {t("Disconnect Gmail")}
          </Button>
        )}
        {disconnect.error && <ErrorBox message={(disconnect.error as Error).message} />}
      </section>
    </div>
  );
}

/** What the chosen category shows, the same on a phone and a desktop. */
export function SettingsContent({ slug }: { slug: SectionSlug }) {
  const site = useSite().code;
  switch (slug) {
    case "profile": return <Profile />;
    case "legal": return <Terms />;
    case "terms": return site === "KR" ? <Terms /> : <PrivacyComplaintForm site={site} />;
    case "account": return <AccountTab />;
    case "ai-use": return <AiUseTab />;
    case "connected-accounts": return <ConnectedAccountsTab />;
    case "language": return <LanguageTab />;
    case "appearance": return <AppearanceTab />;
  }
}
