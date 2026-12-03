"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { DocumentPreviewModal } from "@/components/case/document-preview-modal";
import { useT } from "@/components/site/language-provider";
import { useDictation } from "@/lib/voice/use-dictation";
import { useKrEvidenceAiAllowed } from "@/lib/consent/kr-ai-query";
import { apiFetch } from "@/lib/api/fetch";

type DictationProps = { onWords: (words: string) => void; disabled: boolean };

export function NoteDictation(props: DictationProps) {
  return useKrEvidenceAiAllowed() ? <DictationControl {...props} /> : null;
}

function DictationControl({ onWords, disabled }: DictationProps) {
  const t = useT();
  const voice = useDictation({ onText: onWords });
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
