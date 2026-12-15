import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, expect, it, vi } from "vitest";
import { useAccountConversation } from "../use-account-conversation";
import { AccountConversation } from "../account-conversation";
import { conversationKeys, openConversation, sendTurn, type Conversation, type Attachment } from "@/lib/cases/conversations";

const { consent, attach } = vi.hoisted(() => ({ consent: vi.fn(), attach: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ useSession: () => "owner" }));
vi.mock("@/lib/store", () => ({ isCurrentAccount: () => true }));
vi.mock("@/lib/cases/new-case", () => ({ useStillHere: () => () => true }));
vi.mock("@/lib/consent/sensitive-info", () => ({ useSensitiveInfoGate: () => consent, isSensitiveInfoConsentError: () => false }));
vi.mock("@/lib/lawyers/chosen-lawyer", () => ({ useChosenLawyer: { getState: () => ({ attach }) } }));
vi.mock("@/lib/cases/queries", () => ({ caseKeys: { all: (user: string) => ["cases", user] } }));
vi.mock("@/lib/cases/conversations", async (original) => ({
  ...(await original<typeof import("@/lib/cases/conversations")>()),
  openConversation: vi.fn(),
  sendTurn: vi.fn(),
}));
const thread: Conversation = { id: "saved", caseId: null, title: null, messages: [], documents: [], updatedAt: "2026-12-15" };

it("opens new intake with the original ways to start and resumes a draft directly in the editor", () => {
  const render = (initialText: string) => renderToString(createElement(QueryClientProvider, { client: new QueryClient() },
    createElement(AccountConversation, { initialText })));
  const welcome = render("");
  for (const label of ["Tap to start talking", "Type it instead", "Or start from one of these", "Attach files (optional)"]) {
    expect(welcome).toContain(label);
  }
  expect(welcome).not.toContain("<textarea");
  const draft = render("Hi");
  expect(draft).toMatch(/<textarea[^>]*>Hi<\/textarea>/);
  const send = draft.match(/<button\b[^>]*type="submit"[^>]*>[\s\S]*?<\/button>/)?.[0];
  expect(send).toBeDefined();
  expect(send).not.toMatch(/\sdisabled[=\s>]/);
  expect(send).toContain("Send</button>");
});

function screen(initial?: Conversation, caseId?: string) {
  const onFirstSent = vi.fn();
  let result!: ReturnType<typeof useAccountConversation>;
  function Screen() {
    result = useAccountConversation({ id: initial?.id, caseId, onFirstSent });
    return null;
  }
  const cache = new QueryClient();
  if (initial) cache.setQueryData(caseId ? conversationKeys.forCase("owner", caseId) : conversationKeys.detail("owner", initial.id), initial);
  renderToString(createElement(QueryClientProvider, { client: cache }, createElement(Screen)));
  return { result, cache, onFirstSent };
}
beforeEach(() => {
  vi.resetAllMocks();
  consent.mockResolvedValue(true);
  vi.mocked(openConversation).mockResolvedValue(thread);
  vi.mocked(sendTurn).mockResolvedValue(thread);
});

it("lets hello start an account conversation and saves a direct resume link", async () => {
  const { result, onFirstSent, cache } = screen();
  expect(await result.send(" hi ", [])).toBe(true);
  expect(openConversation).toHaveBeenCalledOnce();
  expect(sendTurn).toHaveBeenCalledWith("saved", expect.objectContaining({ id: expect.any(String), text: "hi", documentIds: [] }), undefined);
  expect(onFirstSent).toHaveBeenCalledExactlyOnceWith("saved");
  expect(cache.getQueryData(conversationKeys.detail("owner", "saved"))).toEqual(thread);
  expect(attach).not.toHaveBeenCalled();
});

it("keeps files and text on the device when the consent step is declined", async () => {
  consent.mockResolvedValue(false);
  const { result, onFirstSent } = screen();
  expect(await result.send("", [{ file: new File(["sensitive"], "letter.pdf") }])).toBe(false);
  expect(openConversation).not.toHaveBeenCalled();
  expect(sendTurn).not.toHaveBeenCalled();
  expect(onFirstSent).not.toHaveBeenCalled();
});

it("resumes a confirmed attachment on another device and retries without another upload", async () => {
  const { result } = screen({ ...thread, documents: [{ id: "doc", name: "receipt.txt", ragStatus: "READY" }] });
  vi.mocked(sendTurn).mockRejectedValueOnce(new Error("service unavailable"));
  expect(await result.send("", [], undefined, ["doc"])).toBe(false);
  expect(await result.send("", [], undefined, ["doc"])).toBe(true);
  expect(vi.mocked(sendTurn).mock.calls[1]).toEqual(vi.mocked(sendTurn).mock.calls[0]);
  expect(sendTurn).toHaveBeenCalledWith("saved", expect.objectContaining({ documentIds: ["doc"], text: undefined }), undefined);
});

it("retries the exact same turn after a lost response and carries a chosen lawyer onto the new case", async () => {
  const linked = { ...thread, caseId: "new-case" };
  vi.mocked(sendTurn).mockRejectedValueOnce(new Error("timeout")).mockResolvedValueOnce(linked);
  const { result, cache } = screen(thread);
  const files: Attachment[] = [];
  expect(await result.send("My wages are overdue.", files)).toBe(false);
  expect(await result.send("My wages are overdue.", files)).toBe(true);
  expect(vi.mocked(sendTurn).mock.calls[1]).toEqual(vi.mocked(sendTurn).mock.calls[0]);
  expect(openConversation).not.toHaveBeenCalled();
  expect(cache.getQueryData(conversationKeys.forCase("owner", "new-case"))).toBeUndefined();
  expect(attach).toHaveBeenCalledExactlyOnceWith("new-case", "owner");
});

it("retries the complete original send when only part was filed to the case", async () => {
  const filed = { ...thread, caseId: "case" };
  const { result, cache } = screen(filed, "case");
  let reply!: Conversation["messages"][number];
  vi.mocked(sendTurn).mockImplementationOnce(async (_, turn) => {
    reply = { id: "reply", role: "assistant", replyToId: turn.id, replyNeedsRetry: true, text: "Retry", suggestions: [], documentIds: [] };
    return { ...filed, messages: [{ id: turn.id, role: "user", text: "Filed sentence.", suggestions: [], documentIds: [] }], accountMessages: [reply] };
  });
  await result.send("Filed sentence. Keep the second sentence private.", [], undefined, ["original-doc"]);
  const payload = result.retryPayload(reply, true);
  expect(payload).toEqual(vi.mocked(sendTurn).mock.calls[0][1]);
  await result.retry(payload!);
  expect(vi.mocked(sendTurn).mock.calls[1]).toEqual(vi.mocked(sendTurn).mock.calls[0]);
  expect(cache.getQueryData(conversationKeys.forCase("owner", "case"))).not.toHaveProperty("accountMessages");
});

it("recovers the original full filed turn on reopen but never retries a private answer from a filing excerpt", () => {
  const user = { id: "u", role: "user" as const, text: "Document only", documentIds: ["old-doc"], suggestions: [] };
  const assistant = { ...user, id: "a", role: "assistant" as const, replyToId: "u", replyNeedsRetry: true };
  const { result } = screen({ ...thread, caseId: "case", messages: [user, assistant] }, "case");
  expect(result.retryPayload(assistant, false)).toMatchObject({ id: "u", text: user.text, documentIds: ["old-doc"] });
  expect(result.retryPayload(assistant, true)).toBeUndefined();
});
