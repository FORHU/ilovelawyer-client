"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ClientSettings } from "@/components/settings/client-settings";

function Settings() {
  const section = useSearchParams().get("section");
  return <ClientSettings section={section} />;
}

export default function SettingsPage() {
  return (
    <Suspense fallback={null}>
      <Settings />
    </Suspense>
  );
}
