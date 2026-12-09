"use client";

import { CircleAlert } from "lucide-react";

export function ErrorBox({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2.5 rounded-input border border-error-line bg-error-bg px-[14px] py-3 text-[13px] leading-[1.5] text-error-ink"
    >
      <CircleAlert size={16} className="mt-px shrink-0" />
      <div>{message}</div>
    </div>
  );
}
