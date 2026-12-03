"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { DocumentPreviewModal } from "@/components/case/document-preview-modal";
import { useT } from "@/components/site/language-provider";
import { useDictation } from "@/lib/voice/use-dictation";
import { useConsents } from "@/lib/consent/consents";
import { apiFetch } from "@/lib/api/fetch";

export function NoteDictation({ onWords, disabled }: { onWords: (words: string) => void; disabled: boolean }) {
  const t = useT();
  const consents = useConsents();
  const allowed = consents.data?.some(c => c.purpose === "AI_PROCESSING" && c.status === "granted" && !c.outdated);
  const voice = useDictation({ onText: onWords });
  if (!allowed) return null;
  return <div>
    <Button type="button" size="sm" variant="quiet" disabled={disabled || voice.phase === "transcribing"} onClick={voice.phase === "recording" ? voice.stop : voice.start}>
      {voice.phase === "recording" ? t("Stop recording") : voice.phase === "transcribing" ? t("Transcribing…") : t("Say the note instead")}
    </Button>
    {voice.error && <p role="alert" className="text-sm text-error">{t(voice.error)}</p>}
  </div>;
}

export function StagedOriginal({ caseId, id, name }: { caseId: string; id: string; name: string }) {
  const t = useT();
  const [url, setUrl] = useState<string | null>(null);
  const preview = useMutation({ mutationFn: () => apiFetch<{ url: string }>(`/api/client/cases/${encodeURIComponent(caseId)}/evidence/drafts/${encodeURIComponent(id)}/url`),
    onSuccess: (source) => setUrl(new URL(source.url, window.location.origin).href) });
  return <>
    <Button type="button" size="sm" variant="quiet" disabled={preview.isPending} onClick={() => preview.mutate()}>{t("Open original")}</Button>
    {preview.isError && <p role="alert" className="text-sm text-error">{t("The original file is unavailable.")}</p>}
    {url && <DocumentPreviewModal name={name} url={url} onClose={() => setUrl(null)} />}
  </>;
}
