"use client";

import { useEffect, useRef, useState } from "react";
import { Download, ExternalLink, FileText, Loader2 } from "lucide-react";
import { fixTransparentCellColors, previewKind } from "@/lib/documents/preview-kind";
import { useT } from "@/components/site/language-provider";

/** Rules that keep docx-preview's pages inside the frame (its own stylesheet sizes them from the
 * source paper size, which overflows a narrow panel with no scrollbar). */
const DOCX_FIT_CSS = `
  .docx-wrapper { width: 100% !important; background: transparent !important; padding: 0 !important; }
  .docx-wrapper > section.docx { width: 100% !important; box-shadow: none !important; margin-bottom: 16px !important; }
  .docx-wrapper * { max-width: 100% !important; box-sizing: border-box !important; }
  .docx-wrapper img { height: auto !important; }
`;

function Loading() {
  const t = useT();
  return (
    <div role="status" className="flex h-full items-center justify-center gap-2 text-[13px] text-ink-2">
      <Loader2 size={16} className="animate-spin" aria-hidden />
      {t("Loading preview…")}
    </div>
  );
}

function Fallback({ name, url, failed }: { name: string; url: string; failed: boolean }) {
  const t = useT();
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
      <FileText size={40} className="text-ink-2" aria-hidden />
      <p className="text-[13px] text-ink-2">
        {failed ? t("We couldn't load this file. Close it and open it again, or download it.") : t("This kind of file can't be shown here.")}
      </p>
      <a href={url} download={name} className="inline-flex items-center gap-1.5 text-[13px] font-medium">
        <Download size={14} aria-hidden />
        {t("Download")}
      </a>
    </div>
  );
}

/** The file itself, drawn in the page. PDFs and images use the browser's own viewer, audio and video
 * its own player; .docx, .xlsx
 * and .txt are drawn here (the file is a same-origin /files/<token> link, so it never goes to a
 * third-party viewer). Fills its parent's height. */
export function DocumentPreview({ name, url, page }: { name: string; url: string; page?: number }) {
  const kind = previewKind(name);
  // PDFs are fetched too: an <iframe> pointed straight at the link shows a blank page when it fails
  // (an expired link is an empty 404/410), with no way to tell, so the bytes are checked first.
  const needsFetch = kind === "pdf" || kind === "docx" || kind === "xlsx" || kind === "text";
  const [loading, setLoading] = useState(needsFetch);
  const [failed, setFailed] = useState(false);
  const [pdfSrc, setPdfSrc] = useState("");
  const [sheets, setSheets] = useState<string[]>([]);
  const [sheet, setSheet] = useState(0);
  const [text, setText] = useState("");
  const docx = useRef<HTMLDivElement>(null);
  const t = useT();

  useEffect(() => {
    if (!needsFetch) return;
    let cancelled = false;
    let objectUrl = "";
    (async () => {
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`Fetch failed: ${res.status}`);
        if (kind === "text") {
          const body = await res.text();
          if (!cancelled) setText(body);
          return;
        }
        const blob = await res.blob();
        if (cancelled) return;
        if (kind === "pdf") {
          // Typed here rather than trusting the stored type: as anything else, the browser would
          // download it instead of showing it, and the frame would be blank again.
          objectUrl = URL.createObjectURL(new Blob([blob], { type: "application/pdf" }));
          setPdfSrc(objectUrl);
        } else if (kind === "docx") {
          const { renderAsync } = await import("docx-preview");
          const container = docx.current;
          if (!container || cancelled) return;
          container.innerHTML = "";
          await renderAsync(blob, container, undefined, { ignoreWidth: true, ignoreHeight: true });
          const style = document.createElement("style");
          style.textContent = DOCX_FIT_CSS;
          container.appendChild(style);
        } else {
          const { default: xlsxPreview } = await import("xlsx-preview");
          // separateSheets gives one plain HTML table per sheet, without the library's fixed-position
          // tab bar and inline script, neither of which works when embedded in a page.
          const html = (await xlsxPreview.xlsx2Html(blob, { minimumRows: 1, minimumCols: 1, separateSheets: true })) as string[];
          if (!cancelled) setSheets(html.map(fixTransparentCellColors));
        }
      } catch {
        if (!cancelled) setFailed(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [kind, needsFetch, url]);

  if (kind === "none" || failed) return <Fallback name={name} url={url} failed={failed} />;

  if (kind === "pdf") {
    if (loading) return <Loading />;
    // FitH: the page starts scaled to the frame width and only needs vertical scroll.
    return <iframe src={`${pdfSrc}#${page && page > 0 ? `page=${page}&` : ""}view=FitH`} title={name} className="h-full w-full border-0" />;
  }

  if (kind === "image") {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- a private, token-proxied file that Next's image optimizer can't fetch
      <img src={url} alt={name} onError={() => setFailed(true)} className="mx-auto h-full max-w-full object-contain p-4" />
    );
  }

  if (kind === "audio" || kind === "video") {
    const Media = kind === "audio" ? "audio" : "video";
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 bg-black/5 p-4">
        <Media src={url} controls preload="metadata" aria-label={name} onError={() => setFailed(true)} className="max-h-full w-full max-w-3xl" />
        <a href={url} download={name} className="inline-flex items-center gap-1.5 text-[13px] font-medium">
          <Download size={14} aria-hidden />
          Download
        </a>
      </div>
    );
  }

  if (kind === "docx") {
    return (
      <div className="h-full overflow-y-auto overscroll-contain bg-surface p-4 text-black md:p-8">
        {loading && <Loading />}
        <div ref={docx} className={loading ? "hidden" : "mx-auto max-w-3xl"} />
      </div>
    );
  }

  if (loading) return <Loading />;

  if (kind === "xlsx") {
    return (
      <div className="flex h-full flex-col bg-surface text-black">
        {sheets.length > 1 && (
          <div className="flex shrink-0 gap-1 overflow-x-auto border-b border-line px-2 pt-2">
            {sheets.map((_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setSheet(i)}
                aria-pressed={i === sheet}
                data-no-tap
                className={`shrink-0 rounded-t-md px-3 py-1.5 text-xs font-medium ${i === sheet ? "bg-chip text-ink" : "text-ink-2 hover:bg-subtle"}`}
              >
                {t("Sheet {n}", { n: i + 1 })}
              </button>
            ))}
          </div>
        )}
        {/* The workbook's own cells as an HTML table: the client's own file, so the same trust as the file. */}
        <div className="min-h-0 flex-1 overflow-auto overscroll-contain p-4 md:p-8" dangerouslySetInnerHTML={{ __html: sheets[sheet] ?? "" }} />
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto overscroll-contain bg-surface p-4 md:p-8">
      <p className="mx-auto max-w-3xl whitespace-pre-wrap break-words text-[13px] text-ink">{text}</p>
    </div>
  );
}

export function OpenInNewTab({ url }: { url: string }) {
  const t = useT();
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={t("Open in a new tab")}
      title={t("Open in a new tab")}
      className="flex size-9 items-center justify-center rounded-full text-ink-2 hover:bg-chip hover:text-ink"
    >
      <ExternalLink size={16} aria-hidden />
    </a>
  );
}
