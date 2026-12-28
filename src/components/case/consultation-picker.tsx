import type { Dispatch, SetStateAction } from "react";
import { useT } from "@/components/site/language-provider";
import { checkboxClass } from "@/components/ui/input";
import { useOpenDocument } from "./document-row";

export function ConsultationPicker({ availableFiles, fileIds, setFileIds, shareConversation, setShareConversation, privatePreviewCaseId }: {
  availableFiles: { id: string; name: string }[];
  fileIds: string[];
  setFileIds: Dispatch<SetStateAction<string[]>>;
  shareConversation: boolean;
  setShareConversation: (checked: boolean) => void;
  privatePreviewCaseId?: string;
}) {
  const t = useT();
  const viewer = useOpenDocument(privatePreviewCaseId ?? "", availableFiles);
  const selectedFileCount = availableFiles.filter((file) => fileIds.includes(file.id)).length;
  const allFilesSelected = availableFiles.length > 0 && selectedFileCount === availableFiles.length;
  const someFilesSelected = selectedFileCount > 0 && !allFilesSelected;
  return <>
    <fieldset className="grid min-w-0 gap-2">
      <legend className="mb-2 font-semibold">{t("Files · Available after approval")}</legend>
      {availableFiles.length === 0 && <p>{t("No files available to share.")}</p>}
      {availableFiles.length > 0 && (
        <label className="flex items-start gap-2 font-medium">
          <input
            type="checkbox"
            className={checkboxClass}
            checked={allFilesSelected}
            ref={(input) => {
              if (input) input.indeterminate = someFilesSelected;
            }}
            onChange={(event) => setFileIds(event.target.checked ? availableFiles.map((file) => file.id) : [])}
          />
          <span className="min-w-0">{t("Select all files")}</span>
        </label>
      )}
      {availableFiles.map((file) => <div key={file.id} className="flex flex-wrap items-baseline gap-2">
        <label className="flex items-start gap-2">
          <input type="checkbox" className={checkboxClass} checked={fileIds.includes(file.id)} onChange={(event) => {
            const checked = event.target.checked;
            setFileIds((ids) => checked ? [...ids, file.id] : ids.filter((id) => id !== file.id));
          }} />
          <span className="min-w-0 [overflow-wrap:anywhere]">{file.name}</span>
        </label>
        {privatePreviewCaseId && <button type="button" className="text-sm underline" disabled={!!viewer.openingId} aria-label={t("Preview {name}", {name: file.name})} onClick={() => viewer.open(file.id)}>{t("Preview")}</button>}
        {viewer.errorFor(file.id) && <p role="alert">{viewer.errorFor(file.id)}</p>}
      </div>)}
    </fieldset>
    <label className="flex items-start gap-2"><input type="checkbox" className={checkboxClass} checked={shareConversation}
      onChange={(e) => setShareConversation(e.target.checked)} /><span className="min-w-0">{t("Include my conversation with the AI after approval")}</span></label>
    {viewer.modal}
  </>;
}
