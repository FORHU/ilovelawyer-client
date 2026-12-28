"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { ChosenLawyerBanner } from "@/components/cases/chosen-lawyer-banner";
import { IntakeChat } from "@/components/cases/intake-chat";
import { GuideButton } from "@/components/tour/guide-button";
import { useFirstCase } from "@/components/shell/first-case";
import { TourHint } from "@/components/tour/tour-hint";
import { useDevice } from "@/components/device/device-provider";
import { EMPTY_INTAKE_DRAFT, type IntakeDraft } from "@/lib/cases/use-intake-chat";
import { addStoryToNotes, KR_HAPPENED_MAX, NOTES_FIELD_MAX } from "@/lib/cases/notes";
import { startStoryUploads } from "@/lib/cases/story-uploads";
import { useRefreshStoryCase } from "@/lib/cases/story";
import { StoryIntake } from "@/components/story/story-intake";
import { bringsStory, readSearchText } from "@/lib/marketing/search-prefill";
import { NewCaseForm } from "@/components/wizard/new-case-form";
import { useSession } from "@/lib/auth/session";
import { sendMessage } from "@/lib/cases/api";
import { describeCasePayload } from "@/lib/cases/describe-case";
import { useCaseAreasQuery } from "@/lib/cases/case-areas";
import {
  formHasContent,
  formOf,
  loadDraftFiles,
  loadDrafts,
  newDraftId,
  putDraft,
  registerOpenDraft,
  removeDraft,
  useDrafts,
  type DraftChat,
} from "@/lib/cases/drafts";
import { useFailedUploads } from "@/lib/failed-uploads";
import { useCreateCaseFromWizard, useStillHere } from "@/lib/cases/new-case";
import { useCreateCaseMutation, useUploadAll } from "@/lib/cases/queries";
import { pendingLawyerId, useChosenLawyer } from "@/lib/lawyers/chosen-lawyer";
import { useSensitiveInfoGate } from "@/lib/consent/sensitive-info";
import { isCurrentAccount } from "@/lib/store";
import { toast } from "@/lib/toast";
import { startNewCase, useWizard } from "@/lib/wizard-store";
import { pickableRegion, type Case } from "@/lib/types";
import { useSite } from "@/components/site/site-provider";
import { useT } from "@/components/site/language-provider";
import { errorKey } from "@/lib/api/fetch";
import { msg } from "@/lib/i18n/msg";

type ChatState = { chat: DraftChat; files: File[] };

const SAVE_MS = 400;

function NewCase() {
  const router = useRouter();
  const refreshStoryCase = useRefreshStoryCase();
  const device = useDevice();
  const firstCase = useFirstCase();
  const t = useT();
  const wiz = useWizard();
  const { create, creating, error } = useCreateCaseFromWizard();
  const createCaseDirect = useCreateCaseMutation();
  const uploadAll = useUploadAll();
  const ensureAgreed = useSensitiveInfoGate();
  const { data: caseAreas } = useCaseAreasQuery();
  const stillHere = useStillHere();
  const [chatCreating, setChatCreating] = useState(false);
  const [chatError, setChatError] = useState("");

  const userId = useSession((s) => s.user?.id);
  const [ready, setReady] = useState(false);
  // The AI chat is the default way in; the 3-step form is the alternative.
  // From the URL, so a "New case" link always lands on the chat even when the form is showing.
  const site = useSite();
  const chatOpen = site.intakeChat === "open";
  const formAsked = useSearchParams().get("mode") === "form";
  const mode = !chatOpen || formAsked ? "form" : "chat";
  // Only the query changes. Keep this draft mounted when switching between the two editors.
  const setMode = (m: "chat" | "form") => window.history.replaceState(null, "", m === "form" ? "/cases/new?mode=form" : "/cases/new");
  const [hasDraft, setHasDraft] = useState(false);
  // Where the phone's Check step portals its Edit and Create icons (see IntakeChatMobile).
  const [actionsSlot, setActionsSlot] = useState<HTMLElement | null>(null);

  // What's here is saved as a draft as it changes (lib/cases/drafts.ts), so leaving it, for another
  // page or another New case, loses nothing; it's continued from Drafts. A case already being made
  // isn't a draft: it finishes in the background and its draft is deleted then.
  const draftId = useRef<string | null>(null);
  const chatState = useRef<ChatState | null>(null);
  // What the chat starts from when it mounts: the saved draft, or where it was before the form.
  const [chatStart, setChatStart] = useState<ChatState | null>(null);
  const modeNow = useRef<"chat" | "form">(mode);
  const busy = useRef(false);
  useEffect(() => {
    modeNow.current = mode;
    busy.current = creating || chatCreating;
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

  const onChatChange = useCallback(
    (state: ChatState) => {
      chatState.current = state;
      saveSoon();
    },
    [saveSoon],
  );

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
      // A story brought from the landing page mustn't land on the draft this tab was on, which stays
      // under Drafts.
      if (bringsStory(modeNow.current)) {
        useWizard.setState({ draftId: null });
        useWizard.getState().reset();
      }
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
      // The chat is always the way in. A form draft left behind is offered as a link, not forced.
      setHasDraft(formHasContent(formOf(useWizard.getState())));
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

  // What the chat gathered goes into the wizard's draft, so creating from the chat and editing in
  // the form share one path (and the form is prefilled instead of making the client retype).
  const loadIntoWizard = (draft: IntakeDraft, files: File[]) => {
    const w = useWizard.getState();
    w.reset();
    w.set({
      title: draft.title,
      areas: draft.areas,
      region: draft.region,
      where: draft.where,
      side: draft.side,
      happened: draft.happened,
      wants: draft.wants,
    });
    draft.others.forEach((o) => {
      w.addOther();
      const added = useWizard.getState().others.at(-1);
      if (added) w.updateOther(added.id, { name: o.name, role: o.role });
    });
    w.addFiles(files);
  };

  // The client's first message IS the submission — no scripted question-by-question gate first.
  // A bare placeholder case is created immediately (describeCasePayload), the client's own text
  // runs as its first message, and chat-wonder's create_case tool reads that and writes the real
  // case details for real, in the background, while the client is already on their case page.
  const onFirstMessage = async (text: string, files: File[]) => {
    if (chatCreating || !text.trim()) return;
    setChatCreating(true);
    setChatError("");
    // The first message goes to the AI, so the step for sensitive information comes first (#173). If it
    // isn't agreed to, nothing is created and what they typed stays in the box.
    if (!(await ensureAgreed({ askAgain: true }))) {
      setChatCreating(false);
      setChatError(msg("The AI can’t read your message until you agree to how sensitive information is handled. You can also fill in the form instead, which the AI doesn’t need to read."));
      return;
    }
    if (!isCurrentAccount(userId)) return;
    const id = draftId.current;
    let created;
    try {
      created = await createCaseDirect.mutateAsync({ ...describeCasePayload(text, caseAreas ?? [], site.regionQuestion), chosenLawyerId: pendingLawyerId(userId) });
    } catch (err) {
      setChatCreating(false);
      setChatError(errorKey(err, msg("We couldn't create the case. Try again.")));
      return;
    }
    if (!isCurrentAccount(userId)) return;
    // It's a case now, not a draft. The next New case starts a new one.
    if (id) removeDraft(id);
    if (useWizard.getState().draftId === id) useWizard.setState({ draftId: null });
    // A lawyer chosen first (Find a lawyer) goes with the case.
    useChosenLawyer.getState().attach(created.id, userId, created.chosenLawyer);
    const notUploaded = await uploadAll(created.id, files);
    if (!isCurrentAccount(userId)) return;
    useFailedUploads.getState().set(created.id, notUploaded);
    void sendMessage(created.id, text);
    setChatCreating(false);
    // Moved on while it was being made (another page, or New case again): it's finished all the
    // same and waits under Your cases, without pulling the client back to it.
    if (stillHere()) router.push(`/cases/${created.id}`);
    else toast.success(t("Your case \"{title}\" is created. You'll find it under Your cases.", { title: created.title }));
  };

  // The story screen (components/story): its text is kept as the draft's chat text, with no
  // conversation, until the story is sent and becomes a case.
  const onStoryChange = (storyText: string) => {
    chatState.current = { chat: { messages: [], step: "start", draft: EMPTY_INTAKE_DRAFT, asked: [], text: storyText }, files: [] };
    saveSoon();
  };
  const continueWithManualStory = (text: string) => {
    const w = useWizard.getState();
    const happened = addStoryToNotes(w.happened, text, site.code === "KR" ? KR_HAPPENED_MAX : NOTES_FIELD_MAX);
    if (happened === null) return false;
    w.set({ happened, step: 1 });
    modeNow.current = "form";
    save();
    setMode("form");
    return true;
  };
  const onStoryCreated = (caseId: string, created?: Case) => {
    // A lawyer chosen first (Find a lawyer) goes with the case, as from the chat.
    if (userId) useChosenLawyer.getState().attach(caseId, userId, created?.chosenLawyer);
    if (userId) startStoryUploads(userId, caseId, useWizard.getState().files, () => refreshStoryCase(caseId));
    const id = draftId.current;
    if (id) removeDraft(id);
    if (useWizard.getState().draftId === id) useWizard.setState({ draftId: null, files: [] });
  };

  // Still used by the scripted review screen reached via "Edit details" — an explicit, opt-in
  // path for someone who wants to check/adjust fields before anything is created, not the default.
  const onChatCreate = (draft: IntakeDraft, files: File[]) => {
    loadIntoWizard(draft, files);
    void create("chat");
  };

  // The story screen is the way in where the site has it, unless a chat already under way was
  // brought back from a draft: that carries on as a chat.
  const storyMode = site.storyIntake === "open" && !chatStart?.chat?.messages.length;

  if (mode === "chat") {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        {/* On a desktop the story screen has nothing to show here (its back button is the phone's). */}
        {/* A first case has the onboarding's bar instead (AppShell), with Skip and no way back. */}
        {(device === "mobile" || !storyMode) && !firstCase && (
        <div className="keyboard-hide mx-auto w-full max-w-[768px] px-4 pt-5 max-md:pt-2 md:px-6">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => router.push("/cases")}
              data-no-tap
              className="flex min-h-11 items-center gap-2 text-[14px] font-medium text-ink-2 md:hidden"
            >
              <ArrowLeft size={16} aria-hidden="true" />
              {t("Cases")}
            </button>
            {/* The phone has no top bar on this screen, so the guide is here. A desktop has it in the app header. */}
            {device === "mobile" && (
              <div className="ml-auto flex items-center gap-2">
                <div ref={setActionsSlot} className="flex items-center gap-2" />
                {/* The guide's new-case tour walks the chat; the story screen has none of its stops. */}
                {!storyMode && <GuideButton variant="bar" />}
              </div>
            )}
          </div>
          {!storyMode && <TourHint className="mt-3" />}
        </div>
        )}
        <ChosenLawyerBanner className="mx-auto mt-3 w-[calc(100%-2rem)] max-w-[736px] md:w-[calc(100%-3rem)]" />
        {storyMode ? (
          <StoryIntake
            initialText={readSearchText() ?? chatStart?.chat?.text ?? ""}
            onTextChange={onStoryChange}
            onManualStory={continueWithManualStory}
            onCreated={onStoryCreated}
            onContinue={(caseId) => router.push(`/cases/${encodeURIComponent(caseId)}?tab=overview`)}
            onUseForm={() => setMode("form")}
          />
        ) : (
        <IntakeChat
          creating={creating || chatCreating}
          error={t(error || chatError)}
          onFirstMessage={onFirstMessage}
          onCreate={onChatCreate}
          onEditDetails={(draft, files) => {
            loadIntoWizard(draft, files);
            useWizard.getState().enter();
            setMode("form");
          }}
          hasDraft={hasDraft}
          headerSlot={actionsSlot}
          onUseForm={() => setMode("form")}
          initial={chatStart ?? undefined}
          onChange={onChatChange}
        />
        )}
      </div>
    );
  }

  return (
    <NewCaseForm
      creating={creating}
      error={t(error)}
      onBack={onBack}
      onNext={onNext}
      onChat={
        chatOpen
          ? () => {
              // Back to the conversation where it was left, not a new one.
              save();
              setChatStart(chatState.current);
              setMode("chat");
              if (bringsStory("chat")) startNewCase();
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
  return (
    <Suspense fallback={null}>
      <NewCase key={round} />
    </Suspense>
  );
}
