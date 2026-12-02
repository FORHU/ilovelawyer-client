"use client";

import { useRef, useState, type FormEvent } from "react";
import { apiFetch } from "@/lib/api/fetch";
import { Button } from "@/components/ui/button";
import { formatDay } from "@/lib/format";
import { COMPLAINT_LABEL } from "@/lib/support/privacy-complaint";

export function PrivacyComplaintForm({ site }: { site: "UK" | "PH" }) {
  const [message, setMessage] = useState("");
  const [receipt, setReceipt] = useState<{ id: string; dueAt: string | null } | null>(null);
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState(false);
  const busy = useRef(false);
  const submission = useRef<{ requestId: string; message: string } | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const text = message.trim();
    if (busy.current || !text) return;
    busy.current = true;
    setSending(true);
    setFailed(false);
    try {
      // A lost response can be retried without opening a second ticket.
      if (submission.current?.message !== text) submission.current = { requestId: crypto.randomUUID(), message: text };
      const result = await apiFetch<{ id: string; dueAt: string | null }>("/api/users/me/privacy-complaints", {
        method: "POST", body: JSON.stringify(submission.current),
      });
      setReceipt({ id: result.id, dueAt: result.dueAt });
      submission.current = null;
      setMessage("");
    } catch {
      setFailed(true);
    } finally {
      busy.current = false;
      setSending(false);
    }
  }

  return (
    <section className="flex flex-col gap-3 rounded-card border border-line bg-surface px-6 py-5 text-sm">
      <h2 className="text-[15px] font-semibold">{COMPLAINT_LABEL[site]}</h2>
      {receipt ? (
        <p role="status">
          We received your request. Reference: <span className="break-all">{receipt.id}</span>
          {site === "UK" && receipt.dueAt && <> We will acknowledge it by {formatDay(receipt.dueAt)}.</>}
        </p>
      ) : (
        <form onSubmit={submit} className="flex flex-col items-start gap-3">
          {site === "UK" && <p>We will acknowledge your complaint within 30 days of receipt.</p>}
          <label className="flex w-full flex-col gap-1">Describe your privacy concern or request
            <textarea className="w-full rounded-md border border-line-input p-2" rows={4} maxLength={4000} required disabled={sending} value={message} onChange={(event) => setMessage(event.target.value)} />
          </label>
          {failed && <p role="alert">We could not confirm receipt. Please try again.</p>}
          <Button type="submit" variant="dark" disabled={sending || !message.trim()}>{sending ? "Sending…" : "Send request"}</Button>
        </form>
      )}
    </section>
  );
}
