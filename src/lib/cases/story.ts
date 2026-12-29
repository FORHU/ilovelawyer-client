import { useSite } from "@/components/site/site-provider";
import { consultationPreviewKey } from "@/lib/lawyer-requests/api";
import { useCallback } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "@/lib/auth/session";
import { ApiError } from "@/lib/api/fetch";
import { pendingLawyerId } from "@/lib/lawyers/chosen-lawyer";
import { isCurrentAccount } from "@/lib/store";
import type { CaseIntake } from "@/lib/types";
import { correctStory, fileStoryAsCase, getIntake, getStoryFacts, startStory, type StoryStarted } from "./api";
import { caseKeys, fetchIntake, isIntakeBusy } from "./queries";
import { answerQuestion, getQuestions, questionsKey, questionsStatusKey } from "./questions";
import { msg } from "@/lib/i18n/msg";
import type { TenantCode } from "@/lib/tenant/client-tenant";

// The story-first way into a new case (components/story): the client tells what happened, the API
// makes the case and the AI reads the story, and "Here's your story so far" shows what it took in.

/** The API's limits on a story (ilovelawyer-api CLIENT_STORY_MIN/MAX_LENGTH). */
export const STORY_MIN_LENGTH = 20;
export const STORY_MAX_LENGTH = 8000;
/** How long one spoken recording of a story may run: ten minutes, which fits within
 * STORY_MAX_LENGTH and the API's 20 dictation starts per 10 minutes (four streams). */
export const STORY_SPEECH_MAX_SECONDS = 600;
/** And on a fix to it (CLIENT_STORY_CORRECTION_MAX_LENGTH). */
export const STORY_FIX_MAX_LENGTH = 1500;

/** Ways to start a story, by kind of problem: a tap puts one in the box, to change however the
 * client likes. The same on every site with the story; translation keys. */
export const STORY_SUGGESTIONS: readonly { area: string; prompts: readonly string[] }[] = [
  { area: msg("Employment"), prompts: [msg("I was let go without notice"), msg("My employer owes me pay")] },
  { area: msg("Housing"), prompts: [msg("My landlord kept my deposit"), msg("I got an eviction notice")] },
  { area: msg("Family"), prompts: [msg("I need help with child support")] },
  { area: msg("Money"), prompts: [msg("Someone owes me money"), msg("A shop won’t refund me")] },
];

/** Starters only one site offers, added to the end of their group: in Korea, getting a jeonse (lump-sum
 * lease) deposit back is one of the most common housing disputes. */
const SITE_PROMPTS: Partial<Record<TenantCode, Record<string, readonly string[]>>> = {
  KR: { Housing: [msg("I want my jeonse deposit back")] },
};

/** The starters a site shows: STORY_SUGGESTIONS plus that site's own. */
export function storySuggestions(site: TenantCode): readonly { area: string; prompts: readonly string[] }[] {
  const extra = SITE_PROMPTS[site] ?? {};
  return STORY_SUGGESTIONS.map((group) => ({ area: group.area, prompts: [...group.prompts, ...(extra[group.area] ?? [])] }));
}

/** Whether the suggestions are still offered: while the box is empty, or holds a suggestion as it
 * was tapped (so another can be tapped instead). Once the client writes their own, they go. */
export function offersSuggestions(text: string, translate: (key: string) => string, site?: TenantCode): boolean {
  const typed = text.trim();
  const groups = site ? storySuggestions(site) : STORY_SUGGESTIONS;
  return !typed || groups.some((group) => group.prompts.some((p) => translate(p) === typed));
}

/** How often to look while the story is being read. */
const READING_POLL_MS = 1500;
/** After this long, the client may carry on while the reading finishes in the background. */
export const READING_PATIENCE_MS = 45_000;

/** A story line's text in pieces, the **marked** ones bold. Nothing else in it is markup: it's shown
 * as plain text. A `**` left without its pair is kept as written. */
export function storySegments(text: string): { text: string; bold: boolean }[] {
  const parts = text.split("**");
  // An even number of parts means an odd number of markers: one has no pair.
  if (parts.length % 2 === 0) return [{ text, bold: false }];
  return parts.map((part, i) => ({ text: part, bold: i % 2 === 1 })).filter((s) => s.text);
}

export type StoryReading =
  /** Still being read, and not for long. */
  | "reading"
  /** Still being read, longer than the client should wait: they may carry on. */
  | "slow"
  /** Read: what we understood is there to show. */
  | "understood"
  /** Not read (it failed, or no reading could start): the client carries on without it. */
  | "unread";

/** Where the reading of a story is, from the intake and how long it has been going. `lookFailed`:
 * asking for the intake kept failing (after the query's own retries), so there's nothing more to
 * wait for here; the reading may still finish, and shows on the case when it does. */
export function storyReading(intake: CaseIntake | undefined, waitedMs: number, lookFailed = false): StoryReading {
  if (!intake || intake.status === "RUNNING") {
    if (lookFailed) return "unread";
    return waitedMs >= READING_PATIENCE_MS ? "slow" : "reading";
  }
  if (intake.status === "READY" || intake.status === "STALE") return "understood";
  return "unread";
}

function useUserId() {
  return useSession((s) => s.user?.id);
}

/** The intake of the case a story made, polled while it's being read. Shares its cache with the
 * case page's Overview, so landing there after shows the same reading at once. */
export function useStoryIntakeQuery(caseId: string | null) {
  const userId = useUserId();
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: caseKeys.intake(userId, caseId ?? ""),
    queryFn: () => fetchIntake(queryClient, userId, caseId!),
    enabled: !!userId && !!caseId,
    refetchInterval: (q) => (isIntakeBusy(q.state.data) ? READING_POLL_MS : false),
  });
}

/** How long to wait before sending a story again. */
const STORY_RETRY_MS = 1000;

/** Sends the story, and once more when the API failed or couldn't be reached: it may have made the
 * case before failing to say so, and the same key then gets that case back (#436). An answer that
 * refuses the story (no consent, too many) stands, and it never goes out under another account. */
export async function sendStory({ story, key }: { story: string; key: string }): Promise<StoryStarted> {
  const userId = useSession.getState().user?.id;
  const lawyerId = pendingLawyerId(userId);
  try {
    return await startStory(story, key, lawyerId);
  } catch (err) {
    if (!(err instanceof ApiError) || (err.status !== 0 && err.status < 500)) throw err;
    await new Promise((resolve) => setTimeout(resolve, STORY_RETRY_MS));
    if (!isCurrentAccount(userId)) throw err;
    // The first failure is the one to show: the second can be about sending twice.
    return startStory(story, key, lawyerId).catch(() => Promise.reject(err));
  }
}

export function useStartStoryMutation() {
  const queryClient = useQueryClient();
  const userId = useUserId();
  return useMutation({
    mutationFn: sendStory,
    onSuccess: (started) => {
      // No case when the story wasn't filed (#387): there's nothing to keep but the reply.
      if (!started.case) return;
      queryClient.setQueryData(caseKeys.detail(userId, started.case.id), started.case);
      if (started.intake) queryClient.setQueryData(caseKeys.intake(userId, started.case.id), started.intake);
      queryClient.invalidateQueries({ queryKey: caseKeys.list(userId) });
    },
  });
}

/** Opens a case from a story that wasn't filed, when the client chooses to. */
export function useFileStoryMutation() {
  const queryClient = useQueryClient();
  const userId = useUserId();
  return useMutation({
    mutationFn: ({ conversationId, turnId }: { conversationId: string; turnId: string }) => fileStoryAsCase(conversationId, turnId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: caseKeys.list(userId) }),
  });
}

/** What the story page shows when the story wasn't filed as a case: the AI's reply to it, and
 * whether the client can still choose to open a case from it. */
export function unfiledStoryOf(started: StoryStarted): { reply: string; conversationId: string; turnId: string; canFile: boolean } {
  const sent = started.accountMessages.find((m) => m.id === started.messageId && m.role === "user");
  const reply = started.accountMessages.find((m) => m.role === "assistant" && m.replyToId === started.messageId)
    ?? started.accountMessages.filter((m) => m.role === "assistant").at(-1);
  // No reply could be written (api #926): the story page's own line says the story was kept.
  return { reply: reply?.replyUnavailable ? "" : reply?.text ?? "", conversationId: started.conversationId, turnId: started.messageId, canFile: !!sent?.filingPending };
}

export function useCorrectStoryMutation(caseId: string | null) {
  const queryClient = useQueryClient();
  const userId = useUserId();
  return useMutation({
    mutationFn: async (text: string) => {
      const id = caseId!;
      const state = await getQuestions(id);
      if (!state?.messages) return correctStory(id, text);
      const updated = await answerQuestion(id, { after: state.messages.at(-1)?.id ?? null, text });
      queryClient.setQueryData(questionsKey(userId, id), updated);
      queryClient.setQueryData(questionsStatusKey(userId, id), updated);
      return { intake: await getIntake(id) };
    },
    onSuccess: ({ intake }) => {
      queryClient.setQueryData(caseKeys.intake(userId, caseId!), intake);
      queryClient.invalidateQueries({ queryKey: caseKeys.messages(userId, caseId!) });
    },
  });
}

/** The case's details may have changed with the reading (a story case gets a suggested title and
 * type of issue), so its cached copy and the list are read again once it's done. */
export function useRefreshStoryCase() {
  const queryClient = useQueryClient();
  const userId = useUserId();
  const site = useSite().code;
  return useCallback(
    (caseId: string) => {
      void queryClient.invalidateQueries({ queryKey: caseKeys.detail(userId, caseId) });
      void queryClient.invalidateQueries({ queryKey: caseKeys.list(userId) });
      void queryClient.invalidateQueries({ queryKey: [...caseKeys.all(userId), "evidence-drafts", caseId] });
      void queryClient.invalidateQueries({ queryKey: consultationPreviewKey(site, userId, caseId) });
    },
    [queryClient, userId, site],
  );
}

/** The facts pop in one after another, this far apart, as in the proposal's prototype. */
export const FACT_STEP_MS = 380;
/** How long one takes to pop in, and how long the last one stays before the screen moves on. */
export const FACT_POP_MS = 300;
export const FACT_LINGER_MS = 700;

/** How many of `count` facts are showing `elapsed` ms after they arrived: the first at once, then
 * one every FACT_STEP_MS. */
export function factsShown(count: number, elapsed: number): number {
  if (count <= 0 || elapsed < 0) return 0;
  return Math.min(count, Math.floor(elapsed / FACT_STEP_MS) + 1);
}

/** How long after they arrive the facts are still popping in (and lingering on the last): the
 * screen waits for them before moving on to what we understood. */
export function factsRevealMs(count: number): number {
  return count > 0 ? (count - 1) * FACT_STEP_MS + FACT_POP_MS + FACT_LINGER_MS : 0;
}

/** The story's key facts as chips, while it's read ("Understanding your story…"). Asked for once per
 * case and kept for the visit: they're only shown, and the reading is what the case keeps. Never
 * retried, since the screen is fine without them. */
export function useStoryFactsQuery(caseId: string | null, enabled: boolean) {
  const userId = useSession((s) => s.user?.id);
  return useQuery({
    queryKey: [...caseKeys.all(userId), "story-facts", caseId] as const,
    queryFn: () => getStoryFacts(caseId!),
    enabled: !!userId && !!caseId && enabled,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    retry: false,
  });
}
