"use client";

import Link from "next/link";
import { useEffect } from "react";
import { TriangleAlert } from "lucide-react";
import { Button, buttonClass } from "@/components/ui/button";
import { useT } from "@/components/site/language-provider";

/** #435: an error anywhere on the case page shows here, inside the app (the sidebar and the header stay), in
 * place of the browser-wide error screen. The tabs keep their own smaller boundaries; this is the last one. */
export default function CaseError({ error, retry }: { error: unknown; retry: () => void }) {
  const t = useT();
  useEffect(() => {
    console.error("Case page failed to show", error);
  }, [error]);
  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-col items-start gap-3 px-4 py-10 sm:px-8">
      <TriangleAlert size={28} aria-hidden />
      <h1 className="text-xl font-semibold">{t("Couldn't show this case")}</h1>
      <p role="alert" className="text-sm text-ink-2">
        {t("Try again, or go back to your cases.")}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={retry}>{t("Try again")}</Button>
        <Link href="/cases" className={buttonClass("soft")}>
          {t("Back to cases")}
        </Link>
      </div>
    </div>
  );
}
