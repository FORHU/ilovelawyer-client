"use client";

import { StoryUploadStatus } from "@/components/story/story-files";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { CaseHeader } from "@/components/case/case-header";
import { Fold } from "@/components/case/fold";
import { useHeaderCollapse } from "@/components/case/use-header-collapse";
import { useDevice } from "@/components/device/device-provider";
import { Consultation } from "@/components/case/consultation";
import { LawyerTab } from "@/components/case/lawyer-tab";
import { Documents } from "@/components/case/overview-docs";
import { CaseGraph } from "@/components/case/graph/case-graph";
import { Overview } from "@/components/case/overview/overview";
import { EvidenceBanner } from "@/components/evidence/evidence-banner";
import { Tabs, type TabDef } from "@/components/case/tabs";
import { ApiError } from "@/lib/api/fetch";
import { firstName } from "@/lib/format";
import { useCaseQuery } from "@/lib/cases/queries";
import { isGraphDisabled, useCaseGraphQuery } from "@/lib/documents/graph";
import { clientRequestStage, useLatestLawyerRequestQuery } from "@/lib/lawyer-requests/api";
import { useHandOverChosenLawyer } from "@/lib/lawyers/use-chosen-lawyer";
import { lawyerTabStatus } from "@/lib/lawyer-requests/tab-status";
import { useT } from "@/components/site/language-provider";

const TAB_IDS = ["chat", "overview", "docs", "graph", "lawyer"];

/** The tab a link asks for (`?tab=lawyer`, from the Support Chat's Withdraw / End / Review), or the Interview. */
const tabFromParam = (value: string | null) => (value && TAB_IDS.includes(value) ? value : "chat");

function Case() {
  const router = useRouter();
  const { id } = useParams<{ id: string }>();
  const { data: c, error, isPending } = useCaseQuery(id);
  useHandOverChosenLawyer(id);
  const { data: latestRequest } = useLatestLawyerRequestQuery(id);
  // The Graph tab shows unless the document graph is switched off for this deployment.
  const graphOff = isGraphDisabled(useCaseGraphQuery(id).error);
  const t = useT();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");
  const [tab, setTab] = useState(() => tabFromParam(tabParam));
  // A link to this case with another ?tab= (the unreadable-files notice's "Go to Documents") opens that tab.
  const [seenTabParam, setSeenTabParam] = useState(tabParam);
  if (seenTabParam !== tabParam) {
    setSeenTabParam(tabParam);
    if (tabParam) setTab(tabFromParam(tabParam));
  }
  // And the URL follows the tab the client picks here, so such a link still changes it afterwards.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if ((params.get("tab") ?? "chat") === tab) return;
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
  const [hadLawyerTab, setHadLawyerTab] = useState(hasLawyerTab);
  if (hadLawyerTab !== hasLawyerTab) {
    setHadLawyerTab(hasLawyerTab);
    setTab(hasLawyerTab ? "lawyer" : "chat");
  }

  const active = (tab === "lawyer" && !hasLawyerTab) || (tab === "graph" && graphOff) ? "chat" : tab;
  // On the phone, the header and the evidence banner fold away once a tab's content is scrolled
  // down, leaving the tabs (#409). Not in the Interview: the chat opens at its newest message, and
  // the keyboard already moves the header aside there.
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const phone = useDevice() === "mobile";
  const headerCollapsed = useHeaderCollapse(root, phone && active !== "chat", active);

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

  const tabs: TabDef[] = [
    { id: "chat", label: t("Interview") },
    { id: "overview", label: t("Overview") },
    { id: "docs", label: t("Documents"), count: c.documents.length },
    ...(graphOff ? [] : [{ id: "graph", label: t("Graph") }]),
    ...(request ? [{ id: "lawyer", label: t("Lawyer"), status: lawyerTabStatus(request.status, firstName(request.lawyer?.name), request.workflow) }] : []),
  ];

  return (
    <div ref={setRoot} className="flex min-h-0 flex-1 flex-col">
      <CaseHeader c={c} collapsed={headerCollapsed} />
      <StoryUploadStatus caseId={c.id} pendingOnly />
      <Fold folded={headerCollapsed}>
        <EvidenceBanner caseId={c.id} hasDocuments={c.documents.length > 0} />
      </Fold>
      <Tabs tabs={tabs} active={active} onChange={setTab} />
      {active === "chat" && <Consultation c={c} />}
      {active === "overview" && (
        <Overview
          c={c}
          onOpenDocument={(documentId) => {
            setFocusDocumentId(documentId);
            setTab("docs");
          }}
          // The Interview tab has no per-message anchor yet, so "You said" just switches to it.
          onOpenChat={() => setTab("chat")}
          onOpenLawyer={hasLawyerTab ? () => setTab("lawyer") : undefined}
        />
      )}
      {active === "docs" && <Documents c={c} focusDocumentId={focusDocumentId} onFocused={clearFocusDocument} onOpenOverview={() => setTab("overview")} />}
      {active === "graph" && (
        <CaseGraph
          caseId={c.id}
          documents={c.documents}
          chat={c}
          onUpload={() => setTab("docs")}
          onConfirmDate={() => setTab("overview")}
        />
      )}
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
