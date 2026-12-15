"use client";

import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { PaymentModal } from "@/components/payment/payment-modal";
import { LawyerRequestModal } from "@/components/case/lawyer-request-modal";
import { LandingWatcher } from "@/components/shell/landing-watcher";
import { SupportDeepLink } from "@/components/support/support-deep-link";
import { TourLayer } from "@/components/tour/tour-layer";
import { Toaster } from "@/components/ui/toaster";
import { UploadPanel } from "@/components/uploads/upload-panel";
import { leaveToLogin } from "@/lib/auth/api";
import { useRestoreSessionQuery } from "@/lib/auth/mutations";
import { useSession } from "@/lib/auth/session";
import { useChatSocket } from "@/lib/cases/chat-socket";
import { useLawyerRequestSocket } from "@/lib/lawyer-requests/socket";
import { useDocumentGraphSocket } from "@/lib/documents/graph";
import { useSupportSocket } from "@/lib/support/socket";
import { useAppSocket } from "@/lib/socket";
import { useApp } from "@/lib/store";
import { useHydrated } from "@/lib/use-hydrated";
import { useDevice } from "@/components/device/device-provider";
import { SensitiveInfoModal } from "@/components/consent/sensitive-info-modal";
import { PrivacyNoticeBanner } from "@/components/consent/privacy-notice-banner";
import { OnboardingBar } from "@/components/onboarding/onboarding-bar";
import { useSite } from "@/components/site/site-provider";
import { PhAiModelNotice } from "./ph-ai-model-notice";
import { PullIndicator, useShellPullToRefresh } from "./pull-to-refresh";
import { AppHeader } from "./app-header";
import { FirstCaseProvider, useFirstCase } from "./first-case";
import { BottomTabBar, MobileTopBar, isImmersive } from "./mobile-nav";
import { Sidebar } from "./sidebar";

/** The phone's top and bottom bars. They read the path (to step aside on a chat), so they render
 * only once the shell is ready: reading the path in AppShell itself would block prerendering. */
function MobileTop({ name }: { name: string }) {
  const pathname = usePathname();
  if (useFirstCase()) return <OnboardingBar skipHref="/cases" />;
  return isImmersive(pathname) ? null : <MobileTopBar name={name} />;
}

/** A desktop's sidebar, and the app header over the page; a new client's first case has neither,
 * only the onboarding's bar (FirstCaseProvider). */
function DesktopSide() {
  return useFirstCase() ? null : <Sidebar />;
}

function DesktopHeader() {
  return useFirstCase() ? <OnboardingBar skipHref="/cases" logo /> : <AppHeader />;
}

function MobileBottom() {
  return isImmersive(usePathname()) ? null : <BottomTabBar />;
}

export function AppShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const site = useSite();
  const device = useDevice();
  const ready = useHydrated();
  const status = useSession((s) => s.status);
  const user = useSession((s) => s.user);
  const claimFor = useApp((s) => s.claimFor);

  // A reload starts with no access token in memory: resume from the refresh cookie, if any.
  useRestoreSessionQuery();
  // The one socket connection (lib/socket.ts), then what listens on it: the signed-in account's
  // own lawyer requests, and AI chat replies (the chat never polls for them).
  useAppSocket();
  useLawyerRequestSocket();
  useDocumentGraphSocket();
  useSupportSocket();
  useChatSocket();

  // Never signed in on this page load: a plain navigation. Signed out mid-session (the session
  // expired): a full load, so nothing of the account stays in memory (see leaveToLogin).
  const wasSignedIn = useRef(false);
  useEffect(() => {
    if (status === "signedIn") wasSignedIn.current = true;
    if (status !== "signedOut") return;
    if (wasSignedIn.current) leaveToLogin();
    else router.replace("/login");
  }, [status, router]);

  // Local (still mocked) case data is per account: drop another account's on this browser.
  useEffect(() => {
    if (ready && user) claimFor(user.id);
  }, [ready, user, claimFor]);

  // Pull-to-refresh on every phone screen: the content area reads the pull (pull-to-refresh.tsx).
  const [content, setContent] = useState<HTMLDivElement | null>(null);
  const pull = useShellPullToRefresh(content, device === "mobile");

  if (!ready || status !== "signedIn") return <div className="h-dvh" />;

  const overlays = (
    <>
      <PaymentModal />
      <LawyerRequestModal />
      <SensitiveInfoModal />
      <TourLayer />
      <Suspense fallback={null}>
        <SupportDeepLink />
      </Suspense>
      <Toaster />
      <UploadPanel />
    </>
  );

  const mobile = device === "mobile";

  // One tree for both: only the chrome around the page changes with the device, and the page's own
  // wrapper keeps its place, so turning a phone or resizing across 768px doesn't remount the route
  // (and lose what was typed, the open modals or the scroll position).
  return (
    <FirstCaseProvider>
    <div data-pull-scope className={mobile ? "flex h-dvh min-h-0 flex-col overflow-hidden" : "flex h-dvh min-h-0 overflow-hidden"}>
      <LandingWatcher />
      {mobile ? <MobileTop name={user?.name || ""} /> : <DesktopSide />}
      <div ref={setContent} className="relative flex min-h-0 min-w-0 flex-1 flex-col bg-surface">
        {mobile && <PullIndicator {...pull} />}
        {!mobile && <DesktopHeader />}
        {user?.role === "USER" && <PrivacyNoticeBanner key={user.id} userId={user.id} />}
        {site.code === "PH" && user?.role === "USER" && <PhAiModelNotice key={`ph-ai-notice-${user.id}`} userId={user.id} />}
        {children}
      </div>
      {mobile ? <MobileBottom /> : null}
      {overlays}
    </div>
    </FirstCaseProvider>
  );
}
