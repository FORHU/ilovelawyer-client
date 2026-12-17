"use client";

import { useEffect, useState } from "react";
import { getDocumentUrl } from "@/lib/cases/api";
import { previewKind } from "@/lib/documents/preview-kind";
import { coverRect } from "./thumb-crop";

// Small previews of a case's files for the graph's cards. Every preview becomes one small picture
// the size of the card's preview area, so a hundred cards on screen are a hundred cheap images:
//  - an image, shrunk and cropped to fill it (a tall screenshot from its top)
//  - a PDF, the top of its first page drawn by PDF.js
//  - a Word file, the top of its first page drawn by docx-preview, then frozen into an SVG picture
//  - a text file, its opening lines
// Each is made once and kept in the browser's Cache Storage, so a later visit shows it without
// downloading the file again. A few are made at a time, so zooming in on a large case doesn't fire
// every request at once.

export type Thumb = { kind: "picture"; src: string } | { kind: "text"; text: string } | { kind: "none" };

/** The picture's size: the card's preview area (260 × 200) at twice the pixels, for sharp screens. */
const THUMB = { width: 520, height: 400 } as const;
/** A Word page as docx-preview draws it (US Letter at 96 dpi). */
const DOCX_PAGE_WIDTH = 816;
const TEXT_CHARS = 1200;
const AT_ONCE = 3;
/** Bump to drop every stored preview, e.g. when the way they're drawn changes. */
const CACHE_NAME = "ilovelawyer-graph-thumbs-v2";

const made = new Map<string, Promise<Thumb>>();
let running = 0;
const waiting: (() => void)[] = [];

async function inTurn<T>(task: () => Promise<T>): Promise<T> {
  if (running >= AT_ONCE) await new Promise<void>((resolve) => waiting.push(resolve));
  running++;
  try {
    return await task();
  } finally {
    running--;
    waiting.shift()?.();
  }
}

// ---- Stored previews ----------------------------------------------------------------------------

function cacheRequest(caseId: string, documentId: string): Request {
  return new Request(new URL(`/__graph-thumbs/${encodeURIComponent(caseId)}/${encodeURIComponent(documentId)}`, window.location.origin));
}

/** Stores the earlier drawings were kept in, dropped once per visit so they don't take up room. */
const OLD_CACHES = ["ilovelawyer-graph-thumbs-v1"];
let oldDropped = false;

async function readStored(caseId: string, documentId: string): Promise<Blob | null> {
  try {
    if (!("caches" in window)) return null;
    if (!oldDropped) {
      oldDropped = true;
      for (const name of OLD_CACHES) void caches.delete(name).catch(() => undefined);
    }
    const cache = await caches.open(CACHE_NAME);
    const hit = await cache.match(cacheRequest(caseId, documentId));
    return hit ? await hit.blob() : null;
  } catch {
    return null;
  }
}

async function store(caseId: string, documentId: string, blob: Blob): Promise<void> {
  try {
    if (!("caches" in window)) return;
    const cache = await caches.open(CACHE_NAME);
    await cache.put(cacheRequest(caseId, documentId), new Response(blob, { headers: { "content-type": blob.type } }));
  } catch {
    // Storage full or blocked: the preview is still shown for this visit.
  }
}

async function fromBlob(blob: Blob): Promise<Thumb> {
  if (blob.type.startsWith("text/plain")) return { kind: "text", text: await blob.text() };
  return { kind: "picture", src: URL.createObjectURL(blob) };
}

// ---- Making previews ------------------------------------------------------------------------------

function newCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function toBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("toBlob failed"))), "image/webp", 0.8));
}

/** An image, shrunk and cropped to fill the preview: a wide one from its middle, a tall one from its top. */
async function shrinkImage(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  try {
    const at = coverRect(bitmap, THUMB);
    const canvas = newCanvas(THUMB.width, THUMB.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("No 2D context");
    ctx.drawImage(bitmap, at.x, at.y, at.width, at.height);
    return await toBlob(canvas);
  } finally {
    bitmap.close();
  }
}

type PdfJs = typeof import("pdfjs-dist");
let pdfjs: Promise<PdfJs> | null = null;

/** PDF.js, loaded on first use, with its worker as a module worker (the pattern Turbopack and webpack both bundle). */
function loadPdfJs(): Promise<PdfJs> {
  pdfjs ??= import("pdfjs-dist").then((lib) => {
    if (!lib.GlobalWorkerOptions.workerPort) {
      lib.GlobalWorkerOptions.workerPort = new Worker(new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url), { type: "module" });
    }
    return lib;
  });
  return pdfjs;
}

/** The top of a PDF's first page: only the part the card shows is drawn. */
async function pdfTop(data: ArrayBuffer): Promise<Blob> {
  const lib = await loadPdfJs();
  const pdf = await lib.getDocument({ data }).promise;
  try {
    const page = await pdf.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: THUMB.width / base.width });
    const canvas = newCanvas(THUMB.width, Math.min(THUMB.height, Math.ceil(viewport.height)));
    await page.render({ canvas, viewport }).promise;
    return await toBlob(canvas);
  } finally {
    void pdf.destroy();
  }
}

/**
 * The top of a Word file's first page, drawn once by docx-preview off screen and frozen into an SVG
 * picture: one image per card instead of a live page of hundreds of elements. Pictures inside the
 * file are left out (an SVG shown as an image can't load them).
 */
async function docxTop(file: Blob): Promise<Blob> {
  const { renderAsync } = await import("docx-preview");
  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  host.style.cssText = `position:fixed;left:-100000px;top:0;width:${DOCX_PAGE_WIDTH}px;background:#fff;pointer-events:none;`;
  document.body.append(host);
  try {
    await renderAsync(file, host, undefined, { inWrapper: false, breakPages: true });
    host.querySelectorAll("section.docx").forEach((section, i) => i > 0 && section.remove());
    host.querySelectorAll("img, image, video, audio, iframe, script").forEach((el) => el.remove());
    const height = Math.round((DOCX_PAGE_WIDTH * THUMB.height) / THUMB.width);
    const body = new XMLSerializer().serializeToString(host);
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="${DOCX_PAGE_WIDTH}" height="${height}" viewBox="0 0 ${DOCX_PAGE_WIDTH} ${height}">` +
      `<rect width="100%" height="100%" fill="#fff"/><foreignObject width="100%" height="100%">${body}</foreignObject></svg>`;
    return new Blob([svg], { type: "image/svg+xml" });
  } finally {
    host.remove();
  }
}

async function make(caseId: string, documentId: string, name: string): Promise<Thumb> {
  const kind = previewKind(name);
  if (kind !== "image" && kind !== "pdf" && kind !== "text" && kind !== "docx") return { kind: "none" };
  const stored = await readStored(caseId, documentId);
  if (stored) return fromBlob(stored);
  const blob = await inTurn(async () => {
    const { url: path } = await getDocumentUrl(caseId, documentId);
    const res = await fetch(new URL(path, window.location.origin).href);
    if (!res.ok) throw new Error(`Fetch failed: ${res.status}`);
    if (kind === "text") return new Blob([(await res.text()).slice(0, TEXT_CHARS)], { type: "text/plain" });
    if (kind === "image") return shrinkImage(await res.blob());
    if (kind === "docx") return docxTop(await res.blob());
    return pdfTop(await res.arrayBuffer());
  });
  void store(caseId, documentId, blob);
  return fromBlob(blob);
}

/** One file's preview: undefined while it's made, null when it couldn't be. */
export function useThumb(caseId: string, documentId: string, name: string): Thumb | null | undefined {
  const key = `${caseId}:${documentId}`;
  const [result, setResult] = useState<{ key: string; thumb: Thumb | null } | null>(null);
  useEffect(() => {
    let cancelled = false;
    let promise = made.get(key);
    if (!promise) {
      promise = make(caseId, documentId, name);
      made.set(key, promise);
      // A failure isn't kept: the next card to show this file tries again.
      promise.catch(() => made.delete(key));
    }
    promise.then(
      (thumb) => !cancelled && setResult({ key, thumb }),
      () => !cancelled && setResult({ key, thumb: null }),
    );
    return () => {
      cancelled = true;
    };
  }, [key, caseId, documentId, name]);
  return result?.key === key ? result.thumb : undefined;
}
