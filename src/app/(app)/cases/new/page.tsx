"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChosenLawyerBanner } from "@/components/cases/chosen-lawyer-banner";
import { EMPTY_INTAKE_DRAFT } from "@/lib/cases/use-intake-chat";
import { addStoryToNotes, KR_HAPPENED_MAX, NOTES_FIELD_MAX } from "@/lib/cases/notes";
import { AccountConversation } from "@/components/cases/account-conversation";
import { clearSearchText, readSearchText } from "@/lib/marketing/search-prefill";
import { NewCaseForm } from "@/components/wizard/new-case-form";
import { useSession } from "@/lib/auth/session";
import {
  formOf,
  loadDraftFiles,
  loadDrafts,
  newDraftId,
  putDraft,
  registerOpenDraft,
  useDrafts,
  type DraftChat,
} from "@/lib/cases/drafts";
import { useCreateCaseFromWizard } from "@/lib/cases/new-case";
import { useWizard } from "@/lib/wizard-store";
import { pickableRegion } from "@/lib/types";
import { useSite } from "@/components/site/site-provider";
import { useT } from "@/components/site/language-provider";

type ChatState = { chat: DraftChat; files: File[] };

const SAVE_MS = 400;

function NewCase() {
  const router = useRouter();
  const t = useT();
  const wiz = useWizard();
  const { create, creating, error } = useCreateCaseFromWizard();
  const userId = useSession((s) => s.user?.id);
  const [ready, setReady] = useState(false);
  // The AI chat is the default way in; the 3-step form is the alternative.
  // From the URL, so a "New case" link always lands on the chat even when the form is showing.
  const site = useSite();
  const chatOpen = site.intakeChat === "open";
  const params = useSearchParams();
  const requestedConversation = params.get("conversation") || undefined;
  const formAsked = params.get("mode") === "form";
  const mode = !chatOpen || formAsked ? "form" : "chat";
  // Only the query changes. Keep this draft mounted when switching between the two editors.
  const setMode = (m: "chat" | "form") => {
    const next = new URLSearchParams(params.toString());
    if (m === "form") next.set("mode", "form");
    else next.delete("mode");
    window.history.replaceState(null, "", `/cases/new${next.size ? `?${next}` : ""}`);
  };
  // What's here is saved as a draft as it changes (lib/cases/drafts.ts), so leaving it, for another
  // page or another New case, loses nothing; it's continued from Drafts. A case already being made
  // isn't a draft: it finishes in the background and its draft is deleted then.
  const draftId = useRef<string | null>(null);
  const chatState = useRef<ChatState | null>(null);
  // What the chat starts from when it mounts: the saved draft, or where it was before the form.
  const [chatStart, setChatStart] = useState<ChatState | null>(null);
  const conversationId = requestedConversation ?? chatStart?.chat.conversationId;
  const modeNow = useRef<"chat" | "form">(mode);
  const busy = useRef(false);
  useEffect(() => {
    modeNow.current = mode;
    busy.current = creating;
  });

  const save = useCallback((): boolean => {
    const id = draftId.current;
    const w = useWizard.getState();
    // Another draft (or none) is open now: this one was deleted, made into a case, or switched away
    // from, and was saved on the way if it was kept.
    if (!id || !userId || busy.current || w.draftId !== id) return false;
    const chat = chatState.current;
    return putDraft({
      id,
      ownerId: userId,
      mode: modeNow.current,
      chat: chat?.chat ?? null,
      chatFiles: modeNow.current === "chat" ? (chat?.files ?? []) : [],
      form: formOf(w),
      formFiles: w.files,
    });
  }, [userId]);

  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const saveSoon = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(save, SAVE_MS);
  }, [save]);

  const saveComposer = useCallback((text: string, files: File[]) => {
    clearSearchText();
    const previous = chatState.current?.chat;
    if (previous?.conversationId) return;
    chatState.current = { chat: previous ? { ...previous, text } : { messages: [], step: "start", draft: EMPTY_INTAKE_DRAFT, asked: [], text }, files };
    saveSoon();
  }, [saveSoon]);

  // Saved on every change to the form, on leaving (unmount, or the tab closing), and right away
  // when New case or another draft is opened (registerOpenDraft).
  useEffect(() => {
    if (!ready) return;
    const now = () => {
      clearTimeout(timer.current);
      return save();
    };
    const unregister = registerOpenDraft(now);
    const unsubscribe = useWizard.subscribe(saveSoon);
    window.addEventListener("pagehide", now);
    return () => {
      unregister();
      unsubscribe();
      window.removeEventListener("pagehide", now);
      now();
    };
  }, [ready, save, saveSoon]);
  useEffect(() => {
    if (ready) saveSoon();
  }, [mode, ready, saveSoon]);

  // Brings back the draft this tab is on (the stores hydrate lazily, see wizard-store and drafts),
  // or starts a new one, then starts at step 1.
  useEffect(() => {
    if (!userId) return;
    let live = true;
    void (async () => {
      await Promise.all([useWizard.persist.rehydrate(), loadDrafts()]);
      if (!live) return;
      useWizard.getState().claimFor(userId);
      let id = useWizard.getState().draftId;
      const saved = id ? useDrafts.getState().drafts[id] : undefined;
      if (saved?.ownerId === userId) {
        const files = saved.fileCount ? await loadDraftFiles(saved.id) : null;
        if (!live) return;
        // A draft saved on "Outside the UK", from when it was offered, picks again.
        useWizard.setState({ ...saved.form, region: pickableRegion(saved.form.region), files: files?.form ?? [] });
        const chat = saved.chat ? { chat: saved.chat, files: files?.chat ?? [] } : null;
        chatState.current = chat;
        setChatStart(chat);
      } else if (!id || saved) {
        id = newDraftId();
        useWizard.setState({ draftId: id });
      }
      draftId.current = id;
      useWizard.getState().enter();
      setReady(true);
    })();
    return () => {
      live = false;
    };
  }, [userId]);

  if (!ready) return null;

  const onNext = () => {
    if (wiz.next(site.regionQuestion, site.code === "KR")) void create("form");
  };
  const onBack = () => {
    if (wiz.back(site.code === "KR")) router.push("/cases");
  };

  const continueWithManualStory = (text: string, files: File[]) => {
    const w = useWizard.getState();
    const happened = addStoryToNotes(w.happened, text, site.code === "KR" ? KR_HAPPENED_MAX : NOTES_FIELD_MAX);
    if (happened === null) return false;
    w.set({ happened, step: 1 });
    w.addFiles(files.filter((file) => !w.files.includes(file)));
    modeNow.current = "form";
    save();
    setMode("form");
    return true;
  };
  const firstSent = (id: string) => {
    const previous = chatState.current?.chat;
    const saved = previous?.messages.length ? { chat: { ...previous, conversationId: id, text: "" }, files: [] } : null;
    chatState.current = saved;
    setChatStart(saved);
    clearTimeout(timer.current);
    save();
    window.history.replaceState(null, "", `/cases/new?conversation=${encodeURIComponent(id)}`);
  };

  if (mode === "chat") {
    const legacy = chatStart?.chat;
    const showHistory = !!legacy?.messages.length && (!requestedConversation || requestedConversation === legacy.conversationId);
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <ChosenLawyerBanner className="mx-auto mt-3 w-[calc(100%-2rem)] max-w-[736px]" />
        {showHistory && <details className="mx-auto w-full max-w-3xl shrink-0 px-4 text-sm">
          <summary className="cursor-pointer py-2">{t("Earlier messages on this device")}</summary>
          <ol className="max-h-36 space-y-2 overflow-y-auto">{legacy.messages.map((message) => <li key={message.id}>
            <strong>{message.role === "user" ? t("You") : t("ilovelawyer AI")}</strong>
            <p className="whitespace-pre-wrap break-words">{message.text}</p>
          </li>)}</ol>
        </details>}
        <AccountConversation key={conversationId ?? "new"} id={conversationId} resumeDraft={showHistory}
          initialText={conversationId ? "" : readSearchText() ?? chatStart?.chat?.text}
          initialFiles={conversationId ? undefined : chatStart?.files?.length ? chatStart.files : wiz.files}
          onCompose={conversationId ? undefined : saveComposer} onFirstSent={firstSent} onManual={continueWithManualStory} />
      </div>
    );
  }

  return (
    <NewCaseForm
      creating={creating}
      error={error}
      onBack={onBack}
      onNext={onNext}
      onChat={
        chatOpen
          ? () => {
              // Back to the conversation where it was left, not a new one.
              save();
              setChatStart(chatState.current);
              setMode("chat");
            }
          : undefined
      }
    />
  );
}

export default function NewCasePage() {
  // New case or a draft opened while already here is the same URL, so nothing would remount: keyed
  // on the press instead, it starts that one rather than showing the one in progress.
  const round = useWizard((s) => s.round);
  const userId = useSession((s) => s.user?.id);
  return (
    <Suspense fallback={null}>
      <NewCase key={`${userId}-${round}`} />
    </Suspense>
  );
}
