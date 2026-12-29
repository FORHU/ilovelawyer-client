import { describe, expect, it } from "vitest";
import type { StoryStarted } from "../api";
import { unfiledStoryOf } from "../story";

const started = (over: Partial<StoryStarted> = {}): StoryStarted => ({
  case: null,
  intake: null,
  messageId: "u1",
  conversationId: "c1",
  accountMessages: [],
  ...over,
});

describe("unfiledStoryOf (#387)", () => {
  it("shows the reply to the story, and offers a case while its filing waits for the client", () => {
    const out = unfiledStoryOf(started({ accountMessages: [
      { id: "u1", role: "user", text: "[QA테스트] 가상 사건입니다.", filingPending: true },
      { id: "a1", role: "assistant", text: "가상 사건이라고 하셔서 사건은 만들지 않았어요.", replyToId: "u1" },
    ] }));
    expect(out).toEqual({ reply: "가상 사건이라고 하셔서 사건은 만들지 않았어요.", conversationId: "c1", turnId: "u1", canFile: true });
  });

  it("offers no case for a general or private story", () => {
    const out = unfiledStoryOf(started({ accountMessages: [
      { id: "u1", role: "user", text: "What is notice pay?", filingPending: false },
      { id: "a1", role: "assistant", text: "Notice pay is…", replyToId: "u1" },
    ] }));
    expect(out.canFile).toBe(false);
    expect(out.reply).toBe("Notice pay is…");
  });

  it("gives an empty reply, never a crash, when the API sends no messages", () => {
    expect(unfiledStoryOf(started())).toEqual({ reply: "", conversationId: "c1", turnId: "u1", canFile: false });
  });

  it("shows the page's own line, not the recorded note, when no reply could be written (api #926)", () => {
    const out = unfiledStoryOf(started({ accountMessages: [
      { id: "u1", role: "user", text: "What is notice pay?", filingPending: true },
      { id: "a1", role: "assistant", text: "Your message has been recorded.", replyToId: "u1", replyUnavailable: true },
    ] }));
    expect(out).toEqual({ reply: "", conversationId: "c1", turnId: "u1", canFile: true });
  });
});
