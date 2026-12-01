"use client";

import { useT } from "@/components/site/language-provider";
import { useSite } from "@/components/site/site-provider";

export function ResidentNumberWarning() {
  const t = useT();
  if (useSite().code !== "KR") return null;
  return <p className="text-[13px] text-ink-2">{t("Remove resident registration numbers before uploading. We mask them in extracted text and AI chat, but your original file is stored as uploaded.")}</p>;
}
