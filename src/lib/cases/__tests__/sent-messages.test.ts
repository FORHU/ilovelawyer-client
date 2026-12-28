import { beforeEach, describe, expect, it } from "vitest";
import type { ChatMessage } from "@/lib/types";
import { hasNothingToShow, useSentMessages, withSentText, type SentMessage } from "../sent-messages";

const said = "It's a design agency in Mapo.\nAbout 12 staff.";
const row = (over: Partial<ChatMessage>): ChatMessage => ({ id: "u1", role: "user", text: "", replyStatus: "PENDING", documentIds: [], createdAt: "2026-12-22T10:00:00Z", ...over });
const sent = (over: Partial<SentMessage> = {}): SentMessage => ({ key: "k1", text: said, documentIds: [], createdAt: "2026-12-22T10:00:00Z", messageId: null, settled: false, ...over });
const shown = (messages: ChatMessage[], ...copies: SentMessage[]) => withSentText(messages, copies).map((m) => m.text);

describe("withSentText", () => {
  it("shows a message as soon as it is sent, with its documents", () => {
    const [m] = withSentText([], [sent({ documentIds: ["d1"] })]);
    expect(m).toMatchObject({ role: "user", text: said, documentIds: ["d1"], replyStatus: "PENDING" });
  });

  it("puts the words on the API's empty message, once, before and after its id is known", () => {
    expect(shown([row({})], sent())).toEqual([said]);
    expect(shown([row({})], sent({ messageId: "u1" }))).toEqual([said]);
    expect(shown([row({})], sent({ messageId: "u1", settled: true }))).toEqual([said]);
  });

  it("keeps showing it between the API taking it and the list catching up", () => {
    expect(shown([row({ id: "u0", text: "before", replyStatus: "DONE" })], sent({ messageId: "u1" }))).toEqual(["before", said]);
  });

  it("uses the API's own words once it has them", () => {
    expect(shown([row({ text: "900101-*******", replyStatus: "DONE" })], sent({ messageId: "u1" }))).toEqual(["900101-*******"]);
  });

  it("keeps the words on a stopped or failed message, also after the next one is sent", () => {
    const failed = row({ replyStatus: "FAILED" });
    const stopped = row({ id: "u2", replyStatus: "CANCELLED" });
    const copies = [sent({ messageId: "u1", settled: true }), sent({ key: "k2", text: "second", messageId: "u2", settled: true }), sent({ key: "k3", text: "third" })];
    expect(shown([failed, stopped, row({ id: "u3" })], ...copies)).toEqual([said, "second", "third"]);
  });

  it("never puts the words on an older message that has none", () => {
    expect(shown([row({ id: "old", replyStatus: "FAILED" })], sent())).toEqual(["", said]);
  });

  it("does not bring back a message the settled list no longer has", () => {
    expect(shown([], sent({ messageId: "u1", settled: true }))).toEqual([]);
  });
});

describe("hasNothingToShow", () => {
  it("is only the client's message with no words, files or recording", () => {
    expect(hasNothingToShow(row({}))).toBe(true);
    expect(hasNothingToShow(row({ replyStatus: "FAILED" }))).toBe(true);
    expect(hasNothingToShow(row({ text: "hi" }))).toBe(false);
    expect(hasNothingToShow(row({ documentIds: ["d1"] }))).toBe(false);
    expect(hasNothingToShow(row({ audioUrl: "/a" }))).toBe(false);
    expect(hasNothingToShow(row({ role: "ai", replyStatus: null }))).toBe(false);
  });

  it("keeps a stopped one, for its \"You stopped this answer.\"", () => {
    expect(hasNothingToShow(row({ replyStatus: "CANCELLED" }))).toBe(false);
  });
});

describe("useSentMessages", () => {
  const store = () => useSentMessages.getState();
  beforeEach(() => store().clear());

  it("follows a message from Send to settled, per case", () => {
    const key = store().add("c1", { text: said, documentIds: ["d1"] });
    store().add("c2", { text: "other" });
    store().update("c1", key, { messageId: "u1" });
    store().update("c1", key, { settled: true });
    expect(store().byCase.c1).toMatchObject([{ text: said, documentIds: ["d1"], messageId: "u1", settled: true }]);
    expect(store().byCase.c2).toMatchObject([{ text: "other", documentIds: [], messageId: null, settled: false }]);
  });

  it("forgets one that did not go", () => {
    store().remove("c1", store().add("c1", { text: said }));
    expect(store().byCase.c1).toEqual([]);
  });

  it("drops the copies the API has words for", () => {
    for (const messageId of ["u1", "u2"]) store().update("c1", store().add("c1", { text: messageId }), { messageId, settled: true });
    store().dropSaved("c1", [row({ text: "u1", replyStatus: "DONE" }), row({ id: "u2", replyStatus: "FAILED" })]);
    expect(store().byCase.c1.map((s) => s.messageId)).toEqual(["u2"]);
  });

  it("puts back the words of a failed message sent from elsewhere, and never twice", () => {
    store().restore("c1", { messageId: "u1", text: said, documentIds: ["d1"] });
    store().restore("c1", { messageId: "u1", text: said });
    expect(store().byCase.c1).toMatchObject([{ text: said, documentIds: ["d1"], messageId: "u1", settled: true }]);
    expect(shown([row({ replyStatus: "FAILED" })], ...store().byCase.c1)).toEqual([said]);
  });

  it("leaves a message still on its way alone when its failure arrives first", () => {
    store().add("c1", { text: said });
    store().restore("c1", { messageId: "u1", text: said });
    expect(store().byCase.c1).toHaveLength(1);
  });

  it("is empty after sign-out", () => {
    store().add("c1", { text: said });
    store().clear();
    expect(store().byCase).toEqual({});
  });
});
