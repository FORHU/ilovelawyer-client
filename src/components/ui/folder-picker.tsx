"use client";

import { useState, type ReactNode } from "react";
import { collectFromFileList, type CollectedUpload } from "@/lib/uploads/collect-entries";

/** Whether this browser can pick a whole folder; most phones can't. */
export function canPickFolders(): boolean {
  return typeof document !== "undefined" && "webkitdirectory" in document.createElement("input");
}

/** A hidden folder picker (`<input webkitdirectory>`), like FilePicker for files: `children` gets
 * `open`. The browser asks its own "Upload N files to this site?" — that is the one confirmation —
 * then `onPick` gets the folder with every file's path. */
export function FolderPicker({ onPick, children }: { onPick: (collected: CollectedUpload) => void; children: (open: () => void) => ReactNode }) {
  const [input, setInput] = useState<HTMLInputElement | null>(null);
  return (
    <>
      <input
        ref={setInput}
        type="file"
        hidden
        multiple
        {...({ webkitdirectory: "", directory: "" } as Record<string, string>)}
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (files.length) onPick(collectFromFileList(files));
        }}
      />
      {children(() => input?.click())}
    </>
  );
}
