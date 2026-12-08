"use client";

import { useEffect, useState, type ReactNode } from "react";

/** The document types the API accepts (ilovelawyer-api ALLOWED_DOCUMENT_EXTENSIONS, less the Excel
 * macro variants, which the client app doesn't offer). HEIC is converted to JPEG by the API;
 * audio and video are transcribed there. checkFiles also narrows this to what GET
 * /api/client/limits says, so a type the API drops is never offered. */
export const DOCUMENT_ACCEPT = ".pdf,.doc,.docx,.xlsx,.txt,.jpg,.jpeg,.png,.webp,.heic,.mp3,.m4a,.wav,.mp4,.webm";

/** A hidden file input. `children` gets `open` to show the browser's file dialog from any button.
 * `accept` narrows what the dialog offers (photos for a photo suggestion: on a phone, the camera or
 * the photo library); the files are still checked against what the API takes. */
export function FilePicker({
  onPick,
  onOpen,
  onCancel,
  multiple = true,
  accept = DOCUMENT_ACCEPT,
  capture,
  children,
}: {
  onPick: (files: File[]) => void;
  onOpen?: () => void;
  onCancel?: () => void;
  multiple?: boolean;
  accept?: string;
  /** Opens a phone's camera instead of its files ("environment": the back camera). */
  capture?: "user" | "environment";
  children: (open: () => void) => ReactNode;
}) {
  // State rather than a ref, so `open` reads no ref during render.
  const [input, setInput] = useState<HTMLInputElement | null>(null);
  useEffect(() => {
    if (!input || !onCancel) return;
    input.addEventListener("cancel", onCancel);
    return () => input.removeEventListener("cancel", onCancel);
  }, [input, onCancel]);
  return (
    <>
      <input
        ref={setInput}
        type="file"
        hidden
        multiple={multiple}
        accept={accept}
        capture={capture}
        onClick={onOpen}
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          // Cleared so picking the same file again still fires onChange.
          e.target.value = "";
          if (files.length) onPick(files);
        }}
      />
      {children(() => input?.click())}
    </>
  );
}
