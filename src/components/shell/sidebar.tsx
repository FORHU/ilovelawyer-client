"use client";

import { useRef, useState, useSyncExternalStore, type MouseEvent } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight, Folder, PanelLeft, Plus, Scale, SlidersHorizontal, type LucideIcon } from "lucide-react";
import { SidebarDrafts, useDraftNav } from "@/components/cases/drafts";
import { GuideButton } from "@/components/tour/guide-button";
import { useDialog } from "@/components/tour/use-dialog";
import { Avatar, Logo, initialsOf } from "@/components/ui/misc";
import { useSession } from "@/lib/auth/session";
import { lookAlikeLabels } from "@/lib/cases/look-alikes";
import { useCasesQuery } from "@/lib/cases/queries";
import { cn } from "@/lib/cn";
import { SIDEBAR_QUERY } from "@/lib/device";
import { titleInitials } from "@/lib/format";
import { requestStatusText } from "@/lib/lawyer-requests/tab-status";
import { useOpenLawyerRequestsQuery } from "@/lib/lawyer-requests/api";
import { useApp } from "@/lib/store";
import { areasLabel } from "@/lib/types";
import { useSite } from "@/components/site/site-provider";
import { useT } from "@/components/site/language-provider";
import { msg } from "@/lib/i18n/msg";

const railBtn =
  "flex size-[34px] shrink-0 items-center justify-center rounded-full border bg-surface text-ink";

const NAV: { href: string; label: string; icon: LucideIcon; match: RegExp }[] = [
  { href: "/cases", label: msg("Cases"), icon: Folder, match: /^\/cases(?!\/new)/ },
  { href: "/lawyers", label: msg("Find a lawyer"), icon: Scale, match: /^\/lawyers/ },
  { href: "/settings", label: msg("Settings"), icon: SlidersHorizontal, match: /^\/settings/ },
];

function subscribe(onChange: () => void) {
  const mq = window.matchMedia(SIDEBAR_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

/** From 1024px the sidebar sits beside the page, open or collapsed as the client left it. Below
 * that only the collapsed rail does, and the open sidebar goes over the page. */
export function Sidebar() {
  const roomy = useSyncExternalStore(subscribe, () => window.matchMedia(SIDEBAR_QUERY).matches, () => true);
  const { sidebarCollapsed, toggleSidebar } = useApp();
  if (!roomy) return <TabletSidebar />;
  return <SidebarAside collapsed={sidebarCollapsed} onToggle={toggleSidebar} />;
}

function TabletSidebar() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <SidebarAside collapsed onToggle={() => setOpen(true)} />
      {open && <SidebarDrawer onClose={() => setOpen(false)} />}
    </>
  );
}

/** The open sidebar over the page, until a page or the guide is picked, a tap outside or Escape. */
function SidebarDrawer({ onClose }: { onClose: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  const t = useT();
  useDialog(panel, () => {
    // Escape in a modal opened from here (delete a draft) closes that modal only.
    if (document.querySelectorAll('[aria-modal="true"]').length === 1) onClose();
  });
  const closeOnPick = (e: MouseEvent) => {
    if ((e.target as Element).closest('a, [data-tour="guide"]')) onClose();
  };

  return (
    <>
      <div aria-hidden onClick={onClose} className="fixed inset-0 z-40 bg-[rgba(20,20,20,.45)]" style={{ animation: "fade-in .15s ease" }} />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={t("Main")}
        tabIndex={-1}
        onClick={closeOnPick}
        className="fixed inset-y-0 left-0 z-40 box-border flex w-[264px] flex-col gap-[14px] overflow-hidden border-r border-line bg-subtle px-3 py-4 shadow-modal outline-none"
        style={{ animation: "fade-in .15s ease" }}
      >
        <SidebarContent collapsed={false} onToggle={onClose} />
      </div>
    </>
  );
}

function SidebarAside({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  return (
    <aside
      className={cn(
        "hidden shrink-0 flex-col gap-[14px] overflow-hidden border-r border-line bg-subtle transition-[width] duration-200 ease-in-out md:flex",
        collapsed ? "w-[52px] px-1.5 py-3" : "w-[264px] px-3 py-4",
      )}
    >
      <SidebarContent collapsed={collapsed} onToggle={onToggle} />
    </aside>
  );
}

function SidebarContent({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const pathname = usePathname();
  const { data: cases = [] } = useCasesQuery();
  const lookAlikes = lookAlikeLabels(cases);
  const { data: openRequests } = useOpenLawyerRequestsQuery();
  const fullName = useSession((s) => s.user?.name ?? "");
  const initials = initialsOf(fullName || "You");
  // A fresh draft each time: a refresh of New case keeps what's typed, a new visit doesn't. One left
  // unfinished on New case is saved under Drafts first.
  const { startNew: onNewCase } = useDraftNav();
  const lawyersOpen = useSite().clientRequests === "open";
  const t = useT();
  const nav = NAV.filter((n) => lawyersOpen || n.href !== "/lawyers").map((n) => ({ ...n, label: t(n.label) }));

  const activeId = /^\/cases\/([^/]+)/.exec(pathname)?.[1];
  const label = collapsed ? t("Expand sidebar") : t("Collapse sidebar");

  return (
    <>
      <div
        className={cn(
          "flex items-center gap-2",
          collapsed ? "justify-center" : "justify-between px-1.5",
        )}
      >
        {!collapsed && <Logo height={22} />}
        <button
          type="button"
          aria-label={label}
          title={label}
          onClick={onToggle}
          data-no-tap
          className="flex size-[34px] items-center justify-center rounded-[10px] text-ink-2 hover:bg-chip"
        >
          <PanelLeft size={18} />
        </button>
      </div>

      {!collapsed ? (
        <>
          <Link
            href="/cases/new"
            onClick={onNewCase}
            data-no-tap
            className="flex h-10 items-center gap-2.5 rounded-full border border-line bg-surface px-3.5 text-[13px] font-medium text-ink no-underline hover:border-line-hover hover:text-ink"
          >
            <Plus size={15} />
            {t("New case")}
          </Link>
          <nav aria-label={t("Main")} className="flex flex-col gap-0.5">
            {nav.map(({ href, label: text, icon: Icon, match }) => (
              <Link
                key={href}
                href={href}
                aria-current={match.test(pathname) ? "page" : undefined}
                className={cn(
                  "flex h-10 items-center gap-2.5 rounded-[10px] px-2.5 text-[13.5px] font-medium text-ink no-underline hover:text-ink",
                  match.test(pathname) ? "bg-chip" : "hover:bg-chip/60",
                )}
              >
                <Icon size={16} aria-hidden />
                {text}
              </Link>
            ))}
            <GuideButton variant="nav" />
          </nav>
          <div className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto">
            <SidebarDrafts collapsed={false} />
            {cases.length > 0 && (
              <div className="px-2.5 pb-1 pt-3 text-[10px] font-semibold uppercase tracking-[1px] text-muted">{t("Your cases")}</div>
            )}
            {cases.map((c) => {
              const openRequest = openRequests?.get(c.id);
              const active = activeId === c.id;
              return (
                <Link
                  key={c.id}
                  href={`/cases/${c.id}`}
                  className={cn(
                    "flex flex-col gap-0.5 rounded-[10px] border px-2.5 py-[9px] no-underline",
                    active ? "border-line bg-surface" : "border-transparent bg-transparent",
                  )}
                >
                  <span className="text-[13px] font-medium leading-snug text-ink">{c.title}</span>
                  <span className={cn("text-[11px]", openRequest || active ? "text-gold" : "text-muted")}>
                    {openRequest ? requestStatusText(openRequest) : areasLabel(c.areas)}
                  </span>
                  {lookAlikes.has(c.id) && <span className="text-[11px] text-muted">{lookAlikes.get(c.id)}</span>}
                </Link>
              );
            })}
          </div>
          <Link
            href="/settings"
            aria-label={t("Account settings")}
            className="flex items-center gap-2.5 border-t border-line px-2.5 pb-0.5 pt-3 text-ink no-underline hover:text-ink"
          >
            <Avatar initials={initials} size={28} className="border-0 bg-ink text-white" />
            <div className="flex-1 truncate text-[13px]">{fullName}</div>
            <ChevronRight size={15} className="text-ink-2" aria-hidden />
          </Link>
        </>
      ) : (
        <>
          <div className="flex min-h-0 flex-1 flex-col items-center gap-2 overflow-y-auto">
            <Link href="/cases/new" onClick={onNewCase} aria-label={t("New case")} title={t("New case")} data-no-tap className={cn(railBtn, "border-line text-ink no-underline hover:text-ink")}>
              <Plus size={15} />
            </Link>
            {nav.map(({ href, label: text, icon: Icon, match }) => (
              <Link
                key={href}
                href={href}
                aria-label={text}
                title={text}
                data-no-tap
                className={cn(railBtn, "no-underline hover:text-ink", match.test(pathname) ? "border-gold bg-chip" : "border-line")}
              >
                <Icon size={15} />
              </Link>
            ))}
            <GuideButton variant="rail" />
            <SidebarDrafts collapsed />
            {cases.map((c) => {
              const on = activeId === c.id;
              const name = [c.title, lookAlikes.get(c.id)].filter(Boolean).join(" · ");
              return (
                <Link
                  key={c.id}
                  href={`/cases/${c.id}`}
                  aria-label={name}
                  title={name}
                  data-no-tap
                  className={cn(
                    "flex size-[34px] shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold text-ink no-underline hover:text-ink",
                    on ? "border-gold bg-chip" : "border-line bg-surface",
                  )}
                >
                  {titleInitials(c.title)}
                </Link>
              );
            })}
          </div>
          <div className="flex flex-col items-center border-t border-line pt-3">
            <Link href="/settings" aria-label={t("Account settings")} title={t("Account settings")}>
              <Avatar initials={initials} size={28} className="border-0 bg-ink text-white" />
            </Link>
          </div>
        </>
      )}
    </>
  );
}
