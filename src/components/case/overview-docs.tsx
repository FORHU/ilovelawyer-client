"use client";

import { Button } from "@/components/ui/button";
import { ErrorBoundary } from "@/components/ui/error-boundary";
import { useT } from "@/components/site/language-provider";
import { CaseDocumentsWorkspace } from "./documents/workspace";
import type { Case } from "@/lib/types";

// Overview moved to components/case/overview/overview.tsx (#45). This file keeps the Documents
// tab, which Overview's document links switch to (via focusDocumentId below).

export interface DocumentsProps {
  c: Case;
  /** Scrolled into view and selected — a document link from Overview (#45). */
  focusDocumentId?: string | null;
  onFocused?: () => void;
  /** Switches to the Overview tab, from the "Cited in your overview" links. */
  onOpenOverview: () => void;
}

export function Documents(props: DocumentsProps) {
  // #435: an error in the tab stays in the tab; the case's header and its other tabs keep working.
  return (
    <ErrorBoundary key={props.c.id} name="Documents tab" fallback={(reset) => <DocumentsFailed retry={reset} />}>
      <CaseDocumentsWorkspace {...props} />
    </ErrorBoundary>
  );
}

function DocumentsFailed({ retry }: { retry: () => void }) {
  const t = useT();
  return (
    <div className="mx-auto flex w-full max-w-[1180px] flex-col items-start gap-3 px-4 py-5 sm:px-8 sm:py-8">
      <p role="alert" className="text-sm">
        {t("Couldn't show your documents. Try again.")}
      </p>
      <Button variant="soft" onClick={retry}>
        {t("Try again")}
      </Button>
    </div>
  );
}
