import { describe, expect, it } from "vitest";
import { EMPTY_REPLY_PACK, parseReplyPack, riskyWords, togglePackItem } from "../reply-pack";

describe("reply pack", () => {
  it("reads a stored pack back, and anything broken as empty", () => {
    expect(parseReplyPack(null)).toEqual(EMPTY_REPLY_PACK);
    expect(parseReplyPack("not json")).toEqual(EMPTY_REPLY_PACK);
    expect(parseReplyPack(JSON.stringify({ ids: ["a", 3, "a", "b"], draft: 7 }))).toEqual({ ids: ["a", "b"], draft: "" });
    expect(parseReplyPack(JSON.stringify({ ids: ["a"], draft: "Hi" }))).toEqual({ ids: ["a"], draft: "Hi" });
  });

  it("adds an item, and takes it out again", () => {
    const one = togglePackItem(EMPTY_REPLY_PACK, "a");
    expect(one.ids).toEqual(["a"]);
    expect(togglePackItem(togglePackItem(one, "b"), "a").ids).toEqual(["b"]);
  });

  it("finds the words to check before sending", () => {
    expect(riskyWords("The flat was left clean, as the photos show.")).toEqual([]);
    expect(riskyWords("I'm sorry about the stain, it was my fault and I'll pay for it.")).toEqual(["sorry", "my fault", "I'll pay"]);
    expect(riskyWords("I agree I owe you £200")).toEqual(["owe", "agree"]);
    expect(riskyWords("I apologise")).toEqual(["apologise"]);
    expect(riskyWords("Borrowed sorrow")).toEqual([]);
  });
});
