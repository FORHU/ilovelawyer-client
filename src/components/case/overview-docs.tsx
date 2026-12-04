"use client";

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
  return <CaseDocumentsWorkspace key={props.c.id} {...props} />;
}
