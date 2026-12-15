"use client";

import { StoryUploadStatus } from "@/components/story/story-files";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { CaseHeader } from "@/components/case/case-header";
import { AccountConversation } from "@/components/cases/account-conversation";
import { CaseIntakeMap } from "@/components/case/intake-map";
import { LawyerTab } from "@/components/case/lawyer-tab";
import { Documents } from "@/components/case/overview-docs";
import { Overview } from "@/components/case/overview/overview";
import { EvidenceBanner } from "@/components/evidence/evidence-banner";
import { Tabs, type TabDef } from "@/components/case/tabs";
import { useSession } from "@/lib/auth/session";
import { ApiError } from "@/lib/api/fetch";
import { firstName } from "@/lib/format";
import { useCaseQuery } from "@/lib/cases/queries";
import { clientRequestStage, useLatestLawyerRequestQuery } from "@/lib/lawyer-requests/api";
import { lawyerTabStatus } from "@/lib/lawyer-requests/tab-status";
import { useT } from "@/components/site/language-provider";

const TAB_IDS = ["conversation", "overview", "docs", "map", "lawyer"];

function tabFromParam(value: string | null) {
  if (value === "graph") return "map";
  return value && TAB_IDS.includes(value) ? value : "conversation";
}

function Case() {
  const router = useRouter();
  const userId = useSession((s) => s.user?.id);
  const { id } = useParams<{ id: string }>();
  const { data: c, error, isPending } = useCaseQuery(id);
  const { data: latestRequest, isSuccess: requestsLoaded } = useLatestLawyerRequestQuery(id);
  const t = useT();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");
  const [tab, setTab] = useState(() => tabFromParam(tabParam));
  // A link to this case with another ?tab= (the unreadable-files notice's "Go to Documents") opens that tab.
  const [seenTabParam, setSeenTabParam] = useState(tabParam);
  if (seenTabParam !== tabParam) {
    setSeenTabParam(tabParam);
    setTab(tabFromParam(tabParam));
  }
  // And the URL follows the tab the client picks here, so such a link still changes it afterwards.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if ((params.get("tab") ?? "conversation") === tab) return;
    params.set("tab", tab);
    window.history.replaceState(window.history.state, "", `${window.location.pathname}?${params}`);
  }, [tab]);
  /** A document link from Overview (#45): switches to Documents and scrolls to that file. */
  const [focusDocumentId, setFocusDocumentId] = useState<string | null>(null);
  const clearFocusDocument = useCallback(() => setFocusDocumentId(null), []);

  // Withdrawn is the client's own deliberate action, so it drops straight back to the ordinary
  // case view rather than leaving a banner; every other status, including the terminal ones, gets
  // a tab (the "No lawyer found" explanation in particular — #19 — is EXPIRED's whole point).
  const request = latestRequest && clientRequestStage(latestRequest.status) !== "withdrawn" ? latestRequest : null;
  const hasLawyerTab = !!request;
  // Adjust state while rendering: jump to the Lawyer tab when a request starts (made here, or on
  // another device — the open-request query covers both).
  const [hadLawyerTab, setHadLawyerTab] = useState<boolean | undefined>(undefined);
  if (requestsLoaded && hadLawyerTab !== hasLawyerTab) {
    setHadLawyerTab(hasLawyerTab);
    if (hadLawyerTab !== undefined) setTab(hasLawyerTab ? "lawyer" : "conversation");
  }

  const notFound = error instanceof ApiError && error.status === 404;
  useEffect(() => {
    if (notFound) router.replace("/cases");
  }, [notFound, router]);

  if (isPending || notFound) return null;
  if (!c) {
    return (
      <div className="flex flex-1 items-center justify-center p-6 text-sm text-ink-2">
        {error instanceof Error ? error.message : t("Couldn't load this case.")}
      </div>
    );
  }

  const active = tab === "lawyer" && !hasLawyerTab ? "conversation" : tab;
  const tabs: TabDef[] = [
    { id: "conversation", label: t("Chat") },
    { id: "overview", label: t("Overview") },
    { id: "docs", label: t("Documents"), count: c.documents.length },
    { id: "map", label: t("Case map") },
    ...(request ? [{ id: "lawyer", label: t("Lawyer"), status: lawyerTabStatus(request.status, firstName(request.lawyer?.name), request.workflow) }] : []),
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <CaseHeader c={c} />
      <StoryUploadStatus caseId={c.id} pendingOnly />
      <EvidenceBanner caseId={c.id} />
      <Tabs tabs={tabs} active={active} onChange={setTab} />
      {active === "conversation" && <AccountConversation key={`${userId}-${id}`} caseId={id} />}
      {active === "map" && <CaseIntakeMap key={`${userId}-${id}`} caseId={id} documents={c.documents} />}
      {active === "overview" && (
        <Overview
          c={c}
          onOpenDocument={(documentId) => {
            setFocusDocumentId(documentId);
            setTab("docs");
          }}
          onOpenChat={() => setTab("conversation")}
          onOpenLawyer={hasLawyerTab ? () => setTab("lawyer") : undefined}
        />
      )}
      {active === "docs" && <Documents c={c} focusDocumentId={focusDocumentId} onFocused={clearFocusDocument} onOpenOverview={() => setTab("overview")} />}
      {active === "lawyer" && request && <LawyerTab c={c} request={request} />}
    </div>
  );
}

export default function CasePage() {
  return (
    <Suspense fallback={null}>
      <Case />
    </Suspense>
  );
}
