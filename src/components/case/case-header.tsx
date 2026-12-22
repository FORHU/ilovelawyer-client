"use client";

import { Responsive } from "@/components/device/responsive";
import type { Case } from "@/lib/types";
import { CaseHeaderDesktop } from "./case-header.desktop";
import { CaseHeaderMobile } from "./case-header.mobile";

/** `collapsed` only applies on the phone; the desktop header is one short row already. */
export function CaseHeader({ c, collapsed }: { c: Case; collapsed?: boolean }) {
  return <Responsive desktop={<CaseHeaderDesktop c={c} />} mobile={<CaseHeaderMobile c={c} collapsed={collapsed} />} />;
}
