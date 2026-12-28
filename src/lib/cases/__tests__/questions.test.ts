import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/fetch";
import {
  END_ALL_ANSWERED,
  END_NOTHING_TO_ASK,
  END_WITH_SKIPS,
  endMessageOf,
  isBehind,
  isStillPreparing,
  progressOf,
  remainingOf,
  retryOf,
  suggestedReplies,
  threadOf,
  type QuestionsState,
} from "../questions";

const state = (over: Partial<QuestionsState> = {}): QuestionsState => ({
  status: "OPEN",
  total: 5,
  answered: 0,
  skipped: 0,
  current: null,
  history: [],
  ...over,
});

describe("suggestedReplies", () => {
  it("shows only the current assistant turn's suggestions", () => {
    const turn = { id: "a", role: "assistant" as const, text: "When was pay due?", suggestions: ["Where could I check the pay date?"] };
    expect(suggestedReplies(state({ messages: [turn] }))).toEqual(turn.suggestions);
    expect(suggestedReplies(state({ messages: [turn, { id: "u", role: "user", text: "Please pause." }] }))).toEqual([]);
    expect(suggestedReplies(state({ messages: [turn, { id: "b", role: "assistant", text: "We can pause." }] }))).toEqual([]);
  });
});

describe("progressOf", () => {
  it("counts answered and skipped details out of the fixed total", () => {
    expect(progressOf(state({ answered: 2, skipped: 1 }))).toEqual({ done: 3, total: 5, percent: 60 });
  });

  it("is full when there was nothing to ask, and never goes past the total", () => {
    expect(progressOf(state({ total: 0 }))).toEqual({ done: 0, total: 0, percent: 100 });
    expect(progressOf(state({ total: 2, answered: 3 })).done).toBe(2);
  });
});

describe("threadOf", () => {
  it("shows a user's interruption and the saved reply once, even if an old plan still has an open question", () => {
    const turns = threadOf(state({
      current: { id: "place", detail: "place", question: "Where?", why: "", followUp: false, chips: [] },
      messages: [{ id: "1", role: "user", text: "The shop in Busan kept my deposit." },
        { id: "2", role: "user", text: "Can I add the receipt tomorrow?" }, { id: "3", role: "assistant", text: "Yes, you can add it later." }],
    }));
    expect(turns.map((turn) => [turn.kind, turn.text])).toEqual([
      ["answer", "The shop in Busan kept my deposit."], ["answer", "Can I add the receipt tomorrow?"], ["reply", "Yes, you can add it later."],
    ]);
  });
  it("lays out each question with what the client said, then the question they're on", () => {
    const turns = threadOf(
      state({
        history: [
          { id: "place", question: "Which part of the UK?", why: "Lawyers are qualified by part.", answer: "Scotland", skipped: false },
          { id: "place.followUp", question: "Which town or city?", why: "", answer: null, skipped: true },
        ],
        current: { id: "terms", detail: "terms", question: "What was your pay?", why: "It sets what you're owed.", chips: [], followUp: false },
      }),
    );
    expect(turns).toEqual([
      { kind: "question", key: "q-place", text: "Which part of the UK?", why: "Lawyers are qualified by part." },
      { kind: "answer", key: "a-place", text: "Scotland", skipped: false },
      { kind: "question", key: "q-place.followUp", text: "Which town or city?", why: "" },
      { kind: "answer", key: "a-place.followUp", text: null, skipped: true },
      { kind: "question", key: "current-terms", text: "What was your pay?", why: "It sets what you're owed." },
    ]);
  });

  it("has no question at the end once done", () => {
    expect(threadOf(state({ status: "DONE", current: null }))).toEqual([]);
  });

  it("shows the clarification, then the client's reply and acknowledgement, before returning to the unanswered question", () => {
    const current = { id: "place", detail: "place" as const, question: "Where?", why: "", chips: [], followUp: false };
    const first = { id: "place", question: "Where?", why: "", answer: "The amount is wrong", value: null, skipped: false, clarification: true, reply: "Which amount?", messageId: "1" };
    const second = { ...first, clarification: false, answer: "He kept £1,020", reply: "I've updated the deduction.", messageId: "2" };
    const turns = threadOf({ current, history: [first, second] });
    expect(turns.map((t) => t.text)).toEqual(["Where?", "The amount is wrong", "Which amount?", "He kept £1,020", "I've updated the deduction.", "Where?"]);
    expect(new Set(turns.map((t) => t.key)).size).toBe(turns.length);
  });
});

describe("endMessageOf", () => {
  it("says what comes next, mentioning the skipped ones for the lawyer", () => {
    expect(endMessageOf(state({ total: 0 }))).toBe(END_NOTHING_TO_ASK);
    expect(endMessageOf(state({ total: 3, answered: 3 }))).toBe(END_ALL_ANSWERED);
    expect(endMessageOf(state({ total: 3, answered: 2, skipped: 1 }))).toBe(END_WITH_SKIPS);
  });
});

describe("remainingOf", () => {
  it("counts what's left to answer while the questions are under way, and nothing otherwise", () => {
    expect(remainingOf(state({ total: 5, answered: 2, skipped: 1 }))).toBe(2);
    expect(remainingOf(state({ status: "DONE", total: 5, answered: 5 }))).toBe(0);
    expect(remainingOf(null)).toBe(0);
    expect(remainingOf(undefined)).toBe(0);
  });
});

describe("isBehind", () => {
  it("re-reads the questions when the screen is behind what's saved, and on nothing else", () => {
    expect(isBehind(new ApiError("moved on", 409, "QUESTION_NOT_CURRENT"))).toBe(true);
    expect(isBehind(new ApiError("done", 409, "QUESTIONS_DONE"))).toBe(true);
    expect(isBehind(new ApiError("not started", 409, "QUESTIONS_NOT_STARTED"))).toBe(true);
    expect(isBehind(new ApiError("chat busy", 409, "TURN_IN_PROGRESS"))).toBe(false);
    expect(isBehind(new Error("network"))).toBe(false);
  });
});

describe("isStillPreparing", () => {
  it("waits on the story's reading or the list being written, and nothing else", () => {
    expect(isStillPreparing(new ApiError("reading", 409, "INTAKE_RUNNING"))).toBe(true);
    expect(isStillPreparing(new ApiError("writing", 409, "QUESTIONS_PREPARING"))).toBe(true);
    expect(isStillPreparing(new ApiError("failed", 502, "QUESTIONS_FAILED"))).toBe(false);
    expect(isStillPreparing(new Error("network"))).toBe(false);
  });
});

describe("retryOf (api#899)", () => {
  const user = (id: string, text: string) => ({ id, role: "user" as const, text });
  const reply = (id: string, replyNeedsRetry?: boolean) => ({ id, role: "assistant" as const, text: "…", replyNeedsRetry });

  it("resends the story's opening turn, after nothing, when its reply couldn't be verified", () => {
    expect(retryOf({ messages: [user("u1", "I wasn't paid."), reply("a1", true)] })).toEqual({ after: null, text: "I wasn't paid." });
  });

  it("resends a later turn after the message before it", () => {
    const messages = [user("u1", "Hi"), reply("a1"), user("u2", "Should I complain?"), reply("a2", true)];
    expect(retryOf({ messages })).toEqual({ after: "a1", text: "Should I complain?" });
  });

  it("offers nothing when the last reply is fine, an earlier one failed, or there are no messages", () => {
    expect(retryOf({ messages: [user("u1", "Hi"), reply("a1", false)] })).toBeNull();
    expect(retryOf({ messages: [user("u1", "Hi"), reply("a1", true), user("u2", "Hello?"), reply("a2")] })).toBeNull();
    expect(retryOf({ messages: [user("u1", "Hi")] })).toBeNull();
    expect(retryOf(null)).toBeNull();
  });
});
