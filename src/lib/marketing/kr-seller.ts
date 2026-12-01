import type { Lang } from "@/lib/i18n/translate";

interface Registrations {
  businessNumber: string;
  mailOrderNumber: string;
}

// Set both together once the Korean registration documents have been checked.
const confirmedRegistrations: Registrations | null = null;

export function sellerRegistrationLine(lang: Lang, registrations = confirmedRegistrations): string {
  if (!registrations || !/^\d{3}-\d{2}-\d{5}$/.test(registrations.businessNumber) || !registrations.mailOrderNumber.trim()) return "";
  return lang === "ko"
    ? ` · 사업자등록번호: ${registrations.businessNumber} · 통신판매업 신고번호: ${registrations.mailOrderNumber.trim()}`
    : ` Korean business registration: ${registrations.businessNumber}. Mail-order registration: ${registrations.mailOrderNumber.trim()}.`;
}
