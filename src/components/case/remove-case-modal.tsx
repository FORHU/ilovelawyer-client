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
import { invalidateLawyerRequests, useOpenLawyerRequestQuery } from "@/lib/lawyer-requests/api";
import { ARCHIVE_BLOCK_TEXT, archiveBlockFor, archiveBlockFromCode, type ArchiveBlock } from "@/lib/cases/removal";
import { useApp } from "@/lib/store";
import type { Case } from "@/lib/types";
import { useT } from "@/components/site/language-provider";
import { useSite } from "@/components/site/site-provider";
import { isErasureUnavailable, useDeleteCaseNow } from "@/lib/cases/queries";

export type RemoveMode = "archive" | "delete";

/** Setting a case aside, or deleting it, with the consequences said first. Mounted only while open. */
export function RemoveCaseModal(props: { c: Case; mode: RemoveMode; onClose: () => void }) {
  const site = useSite();
  if (site.archiveBeforeDelete) return props.mode === "archive" ? <ArchiveFirstArchiveModal {...props} /> : <PermanentDeleteModal {...props} />;
  return <DefaultRemoveCaseModal {...props} />;
}

/** Archiving on an archive-first site (KR, #1087): refused while the case has an open lawyer request,
 * which is never withdrawn on the client's behalf. Says so before the button rather than after. */
function ArchiveFirstArchiveModal({ c, onClose }: { c: Case; onClose: () => void }) {
  const router = useRouter();
  const t = useT();
  const archive = useArchiveCaseMutation();
  const request = useOpenLawyerRequestQuery(c.id);
  const [refused, setRefused] = useState<ArchiveBlock | null>(null);
  const [error, setError] = useState("");
  const block = refused ?? archiveBlockFor(request.data);

  const confirm = () => {
    setError("");
    archive.mutate(c.id, {
      onSuccess: () => {
        useApp.getState().setBanner(t("Case archived. You can restore it from your cases list."));
        onClose();
        router.push("/cases");
      },
      onError: (err) => {
        const code = err instanceof ApiError ? err.code : undefined;
        const blocked = archiveBlockFromCode(code);
        if (blocked) setRefused(blocked);
        else setError(err instanceof Error ? err.message : t("That didn't work. Try again."));
      },
    });
  };

  return (
    <Modal open onClose={onClose} locked={archive.isPending} title={block ? t("This case can't be archived") : t("Archive this case?")} subtitle={c.title}>
      {block ? (
        <p className="text-[13.5px] leading-[1.5] text-ink-2">{t(ARCHIVE_BLOCK_TEXT[block])}</p>
      ) : (
        <p className="text-[13.5px] leading-[1.5] text-ink-2">
          {t("The case moves out of your list and stays safe, with its chat and documents. You can restore it any time, or delete it permanently from Archived.")}
        </p>
      )}
      {error && <ErrorBox message={error} />}
      <div className="flex justify-end gap-2.5">
        <Button variant="outline" onClick={onClose} disabled={archive.isPending}>
          {block ? t("Close") : t("Cancel")}
        </Button>
        {block ? (
          <Button
            variant="primary"
            onClick={() => {
              onClose();
              router.push(`/cases/${c.id}?tab=lawyer`);
            }}
          >
            {t("Open the Lawyer tab")}
          </Button>
        ) : (
          <Button variant="primary" onClick={confirm} disabled={archive.isPending || request.isPending}>
            {archive.isPending ? t("Working…") : t("Archive case")}
          </Button>
        )}
      </div>
    </Modal>
  );
}

/** Deleting an archived case on an archive-first site (KR, #1087): permanent at once, after a plain
 * Yes / No, like the lawyer app's Delete Case. */
function PermanentDeleteModal({ c, onClose }: { c: Case; onClose: () => void }) {
  const t = useT();
  const remove = useDeleteCaseNow();
  const [error, setError] = useState("");

  const confirm = () => {
    setError("");
    remove.mutate(c.id, {
      onSuccess: () => {
        useApp.getState().setBanner(t("Case deleted."));
        onClose();
      },
      onError: (err) => {
        // The chats couldn't be erased: nothing was deleted, and the case is still archived. (apiFetch
        // hides a 5xx's own message, so this says it.)
        if (isErasureUnavailable(err)) return setError(t("We couldn't delete this case right now. Nothing was deleted. Try again later."));
        setError(err instanceof Error ? err.message : t("That didn't work. Try again."));
      },
    });
  };

  return (
    <Modal open onClose={onClose} locked={remove.isPending} title={t("Are you sure you want to delete this case?")} subtitle={c.title}>
      <p className="text-[13.5px] leading-[1.5] text-ink-2">
        {t("This archived case, its chat and its documents will be permanently deleted. This can't be undone.")}
      </p>
      {error && <ErrorBox message={error} />}
      <div className="flex justify-end gap-2.5">
        <Button variant="outline" onClick={onClose} disabled={remove.isPending}>
          {t("No")}
        </Button>
        <Button variant="danger" onClick={confirm} disabled={remove.isPending}>
          {remove.isPending ? t("Deleting…") : t("Yes, delete")}
        </Button>
      </div>
    </Modal>
  );
}

function DefaultRemoveCaseModal({ c, mode, onClose }: { c: Case; mode: RemoveMode; onClose: () => void }) {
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
