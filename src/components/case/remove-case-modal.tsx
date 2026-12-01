"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { ErrorBox } from "@/components/ui/banner";
import { Modal } from "@/components/ui/modal";
import { ApiError } from "@/lib/api/fetch";
import { useSession } from "@/lib/auth/session";
import { useArchiveCaseMutation, useDeleteCaseMutation } from "@/lib/cases/queries";
import { invalidateLawyerRequests } from "@/lib/lawyer-requests/api";
import { useApp } from "@/lib/store";
import type { Case } from "@/lib/types";
import { useT } from "@/components/site/language-provider";
import { useSite } from "@/components/site/site-provider";
import { useDeleteCaseNow } from "@/lib/cases/queries";

export type RemoveMode = "archive" | "delete";

/** Setting a case aside, or deleting it, with the consequences said first. Mounted only while open. */
export function RemoveCaseModal({ c, mode, onClose }: { c: Case; mode: RemoveMode; onClose: () => void }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const userId = useSession((s) => s.user?.id);
  const archive = useArchiveCaseMutation();
  const remove = useDeleteCaseMutation();
  const removeNow = useDeleteCaseNow();
  const [immediate, setImmediate] = useState(false);
  const [error, setError] = useState("");
  const [blockedByLawyer, setBlockedByLawyer] = useState(false);
  const mutation = mode === "archive" ? archive : immediate ? removeNow : remove;
  const deleting = mode === "delete";
  const site = useSite();
  const hasLawyerRequests = site.clientRequests === "open";
  const t = useT();

  const confirm = () => {
    setError("");
    setBlockedByLawyer(false);
    mutation.mutate(c.id, {
      onSuccess: () => {
        // The API just withdrew any open lawyer request on this case as a side effect.
        invalidateLawyerRequests(queryClient, userId, c.id);
        useApp.getState().setBanner(immediate ? t("Case deleted.") : deleting ? t("Your case is pending deletion. You can restore it from Your cases.") : t("Case archived. You can restore it from your cases list."));
        onClose();
        router.push("/cases");
      },
      onError: (err) => {
        setBlockedByLawyer(err instanceof ApiError && err.code === "CASE_HAS_ACTIVE_ENGAGEMENT");
        setError(err instanceof Error ? err.message : t("That didn't work. Try again."));
      },
    });
  };

  return (
    <Modal open onClose={onClose} locked={mutation.isPending} title={deleting ? t("Delete this case?") : t("Archive this case?")} subtitle={c.title}>
      {deleting ? (
        <ul className="flex list-disc flex-col gap-1.5 pl-5 text-[13.5px] leading-[1.5] text-ink-2">
          <li>
            {t("Your case and its documents will be hidden. You have 30 days to restore them under Pending deletion in Your cases.")}
          </li>
          {hasLawyerRequests && <li>{t("Any open lawyer request on this case is withdrawn.")}</li>}
          {site.code === "UK" && <li>{t("A solicitor you hired may keep their own copy.")}</li>}
        </ul>
      ) : (
        <p className="text-[13.5px] leading-[1.5] text-ink-2">
          {hasLawyerRequests
            ? t("The case moves out of your list and stays safe, with its chat, documents and credits. An open lawyer request is withdrawn. You can restore it any time.")
            : t("The case moves out of your list. Its documents are kept, and you can restore it any time.")}
        </p>
      )}
      {error && <ErrorBox message={error} />}
      {deleting && <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={immediate} onChange={e => setImmediate(e.target.checked)} disabled={mutation.isPending} />{t("Delete now and give up my 30-day restore period.")}</label>}
      {blockedByLawyer && hasLawyerRequests && <div className="text-[13px] text-ink-2">{t("Open the Lawyer tab to end the engagement, then come back.")}</div>}
      <div className="flex justify-end gap-2.5">
        <Button variant="outline" onClick={onClose} disabled={mutation.isPending}>
          {t("Cancel")}
        </Button>
        <Button variant={deleting ? "danger" : "primary"} onClick={confirm} disabled={mutation.isPending}>
          {mutation.isPending ? t("Working…") : immediate ? t("Delete now") : deleting ? t("Delete case") : t("Archive case")}
        </Button>
      </div>
    </Modal>
  );
}
