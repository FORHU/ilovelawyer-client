"use client";

import { useEffect, useRef, useState } from "react";
import { krAiNoticePending } from "@/lib/consent/kr-ai";
import { useKrAiTransferNotice } from "@/lib/consent/kr-ai-query";
import { useSite } from "@/components/site/site-provider";
import { useT } from "@/components/site/language-provider";
import { useSensitiveInfoGate } from "@/lib/consent/sensitive-info";
import {
  STORY_MAX_LENGTH,
  STORY_MIN_LENGTH,
  STORY_SPEECH_MAX_SECONDS,
  storyReading,
  unfiledStoryOf,
  useCorrectStoryMutation,
  useFileStoryMutation,
  useRefreshStoryCase,
  useStartStoryMutation,
  factsRevealMs,
  factsShown,
  useStoryFactsQuery,
  useStoryIntakeQuery,
} from "@/lib/cases/story";
import { clearSearchText } from "@/lib/marketing/search-prefill";
import { appendSpoken } from "@/lib/voice/live-dictation";
import { useLiveDictation } from "@/lib/voice/use-live-dictation";
import type { Case } from "@/lib/types";
import { uploadId } from "@/lib/uploads/transfer";
import { useOnline } from "@/lib/use-online";
import { ApiError, errorKey } from "@/lib/api/fetch";
import { msg } from "@/lib/i18n/msg";

export interface StoryProps {
  /** Where the story starts from: what was typed on the landing page, or a saved draft. */
  initialText: string;
  /** The story as it changes, before it's sent, to keep as a draft. */
  onTextChange?: (text: string) => void;
  /** The case exists now: it's no longer a draft. `created`: the case,
   * when the story made it (not when the client filed it after). */
  onCreated: (caseId: string, created?: Case) => void;
  /** Open the saved case overview. */
  onContinue: (caseId: string) => void;
  /** The form instead, for someone who'd rather not tell it. */
  onUseForm: () => void;
  onManualStory: (text: string) => boolean;
}

/** Which screen: telling the story, checking what we understood, or fixing it. */
export type StoryView = "tell" | "check" | "fix";

/** The API's own message, which is written for the client. Anything else (a script error) is never
 * shown as it is: the fallback stands in for it (#387). A key, translated where it's shown. */
function messageOf(err: unknown, fallback: string): string {
  return err instanceof ApiError ? errorKey(err, fallback) : fallback;
}

/** Everything the story screen does, apart from how it's laid out: the story and its recording,
 * sending it, waiting for the reading, and the fix. */
export function useStory({ initialText, onTextChange, onCreated, onUseForm, onManualStory }: Pick<StoryProps, "initialText" | "onTextChange" | "onCreated" | "onUseForm" | "onManualStory">) {
  const t = useT();
  const site = useSite();
  const notice = useKrAiTransferNotice(site.code === "KR");
  const aiNoticePending = krAiNoticePending(site.code, notice.data);
  const [text, setText] = useState(initialText);
  // Typing was chosen (or there's already something to read over): the editor shows.
  const [typing, setTyping] = useState(initialText.trim().length > 0);
  // Some of the story was spoken, so the editor asks for a read-over of the words heard.
  const [heard, setHeard] = useState(false);
  const [view, setView] = useState<StoryView>("tell");
  const [caseId, setCaseId] = useState<string | null>(null);
  const [fix, setFix] = useState("");
  // A translation key (or the API's own text), so it follows the language when that is switched.
  const [error, setError] = useState("");
  // When the current reading started, and the time now, ticking only while it's being waited on.
  const [readingSince, setReadingSince] = useState(0);
  const [now, setNow] = useState(0);

  const ensureAgreed = useSensitiveInfoGate();
  const start = useStartStoryMutation();
  // The story last sent and its key, until it gets an answer: pressing Continue again on the same
  // words after a failure opens the case the API may already have made, not a second one.
  const sent = useRef<{ story: string; key: string } | null>(null);
  const file = useFileStoryMutation();
  // The story was answered without making a case (#387): the AI's reply, and whether a case can still be opened from it.
  const [unfiled, setUnfiled] = useState<ReturnType<typeof unfiledStoryOf> | null>(null);
  const correct = useCorrectStoryMutation(caseId);
  const intake = useStoryIntakeQuery(caseId);
  const refreshCase = useRefreshStoryCase();

  // Spoken words go after anything already there, to read over and fix before sending. One
  // recording carries on past the API's 3 minutes, up to STORY_SPEECH_MAX_SECONDS.
  const recorder = useLiveDictation({
    onText: (spoken) => {
      setText((before) => appendSpoken(before, spoken));
      setTyping(true);
      setHeard(true);
    },
    chainUpTo: STORY_SPEECH_MAX_SECONDS,
  });

  // What was typed into the landing page's search was read into the story; it lands only once.
  useEffect(() => {
    clearSearchText();
  }, []);

  const onTextChangeRef = useRef(onTextChange);
  useEffect(() => {
    onTextChangeRef.current = onTextChange;
  });
  useEffect(() => {
    if (!caseId) onTextChangeRef.current?.(text);
  }, [text, caseId]);

  const online = useOnline();
  // Offline, the intake query pauses rather than fails, so the reading simply waits for the connection.
  const reading = caseId ? storyReading(intake.data, now - readingSince, intake.isError) : null;
  const waiting = view === "check" && (reading === "reading" || reading === "slow");
  // The facts picked out of the story, shown while it's read: asked for as soon as there's a case,
  // then popping in one after another from when they arrived.
  const facts = useStoryFactsQuery(caseId, reading === "reading" || reading === "slow");
  const factList = facts.data?.facts ?? [];
  const factsAt = factList.length ? facts.dataUpdatedAt : null;
  const revealMs = factsRevealMs(factList.length);
  const [clock, setClock] = useState(0);
  useEffect(() => {
    if (factsAt === null) return;
    const tick = setInterval(() => {
      setClock(Date.now());
      if (Date.now() - factsAt >= revealMs) clearInterval(tick);
    }, 100);
    return () => clearInterval(tick);
  }, [factsAt, revealMs]);
  const shownFacts = factsAt === null ? [] : factList.slice(0, factsShown(factList.length, clock - factsAt));
  // A reading done while the facts are still popping in waits for the last of them. Facts that come
  // after the reading was already done never take the screen back.
  const holding = reading === "understood" && factsAt !== null && factsAt <= intake.dataUpdatedAt && clock - factsAt < revealMs;
  useEffect(() => {
    if (!waiting) return;
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, [waiting]);

  // A story case gets a suggested title and type of issue with its reading.
  useEffect(() => {
    if (reading === "understood" && caseId) refreshCase(caseId);
  }, [reading, caseId, refreshCase]);

  function beginReading() {
    const at = Date.now();
    setReadingSince(at);
    setNow(at);
    setView("check");
  }

  function openForm() {
    if (text.trim()) {
      if (!onManualStory(text)) {
        setError(msg("Your story and your existing form notes are too long to combine. Shorten the story and try again. Your existing notes are saved."));
      }
      return;
    }
    onUseForm();
  }

  async function send() {
    const story = text.trim();
    if (story.length < STORY_MIN_LENGTH) {
      setError(msg("Tell us a little more: a sentence or two is enough."));
      return;
    }
    // A long recording can say more than fits; the box's own limit only stops typing.
    if (story.length > STORY_MAX_LENGTH) {
      setError(msg("Your story is too long to send in one go. Shorten it a little, and you can add the rest when we ask."));
      return;
    }
    setError("");
    // The AI reads it, so the step for sensitive information comes first. Declined, nothing is made
    // and the story stays as it is.
    let choseForm = false;
    const agreed = await ensureAgreed({
      askAgain: true,
      onUseForm: () => {
        choseForm = true;
        openForm();
      },
    });
    if (!agreed) {
      if (choseForm) return;
      if (site.code === "KR") {
        setError(aiNoticePending
          ? msg("AI story processing is unavailable while we prepare the overseas transfer notice.")
          : msg("Your story was not sent. AI needs both consent choices. You can also use the manual form."));
        return;
      }
      setError(msg("We can’t read your story until you agree to how sensitive information is handled. You can fill in the form instead."));
      return;
    }
    setUnfiled(null);
    if (sent.current?.story !== story) sent.current = { story, key: uploadId() };
    start.mutate(sent.current, {
      onSuccess: (started) => {
        sent.current = null;
        if (!started.case) {
          // Not filed: the story stays in the box, with the AI's reply under it.
          setUnfiled(unfiledStoryOf(started));
          return;
        }
        opened(started.case.id, started.case);
      },
      onError: (err) => setError(messageOf(err, msg("We couldn’t save your story. Try again."))),
    });
  }

  function opened(id: string, created?: Case) {
    setUnfiled(null);
    setCaseId(id);
    onCreated(id, created);
    beginReading();
  }

  /** The client chose to open a case from a story the AI kept out of one. */
  function fileUnfiled() {
    if (!unfiled?.canFile || file.isPending) return;
    setError("");
    file.mutate({ conversationId: unfiled.conversationId, turnId: unfiled.turnId }, {
      onSuccess: (state) => {
        if (state.caseId) opened(state.caseId);
        else setError(msg("We couldn’t open a case from your story. Try again, or fill in the form instead."));
      },
      onError: (err) => setError(messageOf(err, msg("We couldn’t open a case from your story. Try again, or fill in the form instead."))),
    });
  }

  function sendFix() {
    const value = fix.trim();
    if (!value || !caseId) return;
    setError("");
    correct.mutate(value, {
      onSuccess: () => {
        setFix("");
        beginReading();
      },
      onError: (err) => setError(messageOf(err, msg("We couldn’t send your fix. Try again."))),
    });
  }

  return {
    aiNoticePending,
    openForm,
    text,
    setText: (value: string) => {
      setText(value);
      // Nothing left of what was spoken.
      if (!value.trim()) setHeard(false);
      if (error) setError("");
    },
    /** The AI's reply when the story wasn't made into a case, and whether one can still be opened from it. */
    unfiled,
    fileUnfiled,
    filing: file.isPending,
    typing,
    heard,
    typeInstead: () => {
      recorder.clearError();
      setTyping(true);
    },
    /** Clears the story, back to the first screen. Only before it's sent. */
    startOver: () => {
      recorder.cancel();
      recorder.clearError();
      setText("");
      setTyping(false);
      setHeard(false);
      setError("");
      setUnfiled(null);
    },
    recorder,
    startTalking: () => recorder.startAfterConsent(() => ensureAgreed({ askAgain: true, onUseForm: openForm })),
    /** Tells the AI nothing yet: there's no case until this is pressed. */
    send: () => void send(),
    sending: start.isPending,
    canSend: online && text.trim().length >= STORY_MIN_LENGTH && !start.isPending && !file.isPending && recorder.phase === "idle",
    /** The browser has no connection: nothing can be sent, and what's written stays (as a draft). */
    online,

    view,
    caseId,
    intake: intake.data,
    /** The reading, still "reading" while its facts finish popping in. */
    reading: holding ? ("reading" as const) : reading,
    /** Picked out of the story while it's read, as many as have popped in so far. */
    facts: shownFacts,
    openFix: () => {
      setError("");
      setView("fix");
    },
    closeFix: () => {
      setError("");
      setView("check");
    },
    fix,
    setFix,
    sendFix,
    sendingFix: correct.isPending,
    error: error && t(error),
  };
}

export type StoryController = ReturnType<typeof useStory>;
