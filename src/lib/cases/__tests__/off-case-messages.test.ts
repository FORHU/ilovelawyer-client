import { describe, expect, it } from "vitest";
import type { AccountMessage, ChatMessage } from "@/lib/types";
import { withOffCase } from "../off-case-messages";

const at = (second: number) => new Date(Date.UTC(2026, 11, 22, 10, 0, second)).toISOString();
const row = (id: string, second: number, over: Partial<ChatMessage> = {}): ChatMessage => ({ id, role: "user", text: id, replyStatus: "DONE", documentIds: [], createdAt: at(second), ...over });
const kept = (id: string, second: number, role: AccountMessage["role"] = "user"): AccountMessage => ({ id, role, text: id, createdAt: at(second) });

describe("withOffCase", () => {
  it("leaves the chat as it is with nothing kept off the case, or an API that doesn't say", () => {
    const messages = [row("u1", 1)];
    expect(withOffCase(messages, undefined)).toBe(messages);
    expect(withOffCase(messages, [])).toBe(messages);
  });

  it("puts a message and its reply back where they were said, marked as not on the case", () => {
    const shown = withOffCase([row("u1", 1), row("a1", 2, { role: "ai", replyStatus: null }), row("u3", 5)], [kept("u2", 3), kept("a2", 4, "assistant")]);
    expect(shown.map((m) => [m.id, m.role, !!m.offCase])).toEqual([["u1", "user", false], ["a1", "ai", false], ["u2", "user", true], ["a2", "ai", true], ["u3", "user", false]]);
    expect(shown[2].replyStatus).toBe("DONE");
    expect(shown[3].replyStatus).toBeNull();
  });

  it("puts a reply kept off the case under the message that is on it", () => {
    expect(withOffCase([row("u1", 1), row("u2", 3)], [kept("a1", 2, "assistant")]).map((m) => m.id)).toEqual(["u1", "a1", "u2"]);
  });

  it("shows a message once when it is still listed as waiting", () => {
    const shown = withOffCase([row("u1", 1, { text: "", replyStatus: "PENDING" })], [kept("u1", 1), kept("a1", 2, "assistant")]);
    expect(shown.map((m) => m.text)).toEqual(["u1", "a1"]);
  });

  it("keeps a recorded note a note when it's off the case (api #926)", () => {
    const shown = withOffCase([], [kept("u1", 1), { ...kept("a1", 2, "assistant"), text: "Your message has been recorded.", replyUnavailable: true }]);
    expect(shown.map((m) => [m.id, m.role, !!m.replyUnavailable])).toEqual([["u1", "user", false], ["a1", "ai", true]]);
    expect("replyUnavailable" in shown[0]).toBe(false);
  });

  it("says why once, on the client's message and never on the reply", () => {
    const reason = (over: Partial<AccountMessage>) => ({ ...kept("u2", 3), ...over });
    const shown = withOffCase([row("u1", 1)], [
      reason({ offCaseReason: "general" }),
      { ...kept("a2", 4, "assistant"), replyToId: "u2", offCaseReason: "general" },
      { ...kept("a1", 2, "assistant"), replyToId: "u1", offCaseReason: "partial", leftOut: "private words" },
    ]);
    expect(shown[0].leftOut).toBe("private words");
    expect(shown.map((m) => [m.id, m.offCaseReason, !!m.offCase])).toEqual([["u1", "partial", false], ["a1", undefined, true], ["u2", "general", true], ["a2", undefined, true]]);
  });

  it("still says a message was partly added with an API that gives no reason, but not what was left out", () => {
    const [u1] = withOffCase([row("u1", 1)], [{ ...kept("a1", 2, "assistant"), replyToId: "u1" }]);
    expect([u1.offCaseReason, u1.leftOut, u1.offCase]).toEqual(["partial", undefined, undefined]);
  });

  it("says nothing on a message the client added themselves", () => {
    const shown = withOffCase([row("u1", 1)], [{ ...kept("a1", 2, "assistant"), replyToId: "u1", offCaseReason: null }]);
    expect(shown.map((m) => m.offCaseReason)).toEqual([undefined, undefined]);
  });
});
