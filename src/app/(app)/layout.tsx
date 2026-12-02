import type { Metadata } from "next";
import { DeviceProvider } from "@/components/device/device-provider";
import { AppShell } from "@/components/shell/app-shell";
import { NOINDEX } from "@/lib/seo/page-seo";

// The signed-in app is never in search results (lib/seo).
export const metadata: Metadata = { robots: NOINDEX };

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <DeviceProvider>
      <AppShell>{children}</AppShell>
    </DeviceProvider>
  );
}
