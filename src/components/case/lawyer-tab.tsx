"use client";

import { DirectConsultationStatus } from "./direct-consultation-status";
import { Responsive } from "@/components/device/responsive";
import type { LawyerRequest } from "@/lib/lawyer-requests/api";
import type { Case } from "@/lib/types";
import { LawyerTabDesktop } from "./lawyer-tab.desktop";
import { LawyerTabMobile } from "./lawyer-tab.mobile";

export interface LawyerTabProps {
  c: Case;
  request: LawyerRequest;
}

/** Where the lawyer request stands, the quotes and the conversation: one view per device, one hook
 * (use-lawyer-tab), and the stage cards both share (lawyer-stages). The shell doesn't scroll, so
 * each view scrolls its own content, the direct one included. */
export function LawyerTab(props: LawyerTabProps) {
  if (props.request.workflow === "KR_DIRECT" || props.request.workflow === "DIRECT") return (
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
      <div className="mx-auto w-full max-w-[1120px] px-4 pb-[max(32px,env(safe-area-inset-bottom))] pt-4 md:px-10 md:pb-14 md:pt-7">
        <DirectConsultationStatus key={props.request.id} {...props} />
      </div>
    </div>
  );
  return <Responsive desktop={<LawyerTabDesktop {...props} />} mobile={<LawyerTabMobile {...props} />} />;
}
