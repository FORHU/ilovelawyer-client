import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useSession } from "@/lib/auth/session";
import { useChosenLawyer } from "@/lib/lawyers/chosen-lawyer";
import { useApp } from "@/lib/store";
import { sendStory } from "../story";

const sent = vi.fn<(url: string, init: { body: string; headers: Record<string, string> }) => Promise<Response>>();
const made = { case: { id: "c1" }, messageId: "m1", intake: null, conversationId: "v1", accountMessages: [] };
const ok = async () => Response.json(made, { status: 202 });
const status = (code: number, message: string) => async () => Response.json({ message }, { status: code });

const signIn = (id: string) => {
  useSession.setState({ user: { id } as never });
  useApp.setState({ ownerId: id });
};
beforeEach(() => {
  signIn("a");
  vi.useFakeTimers();
  vi.stubGlobal("fetch", sent);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  sent.mockReset();
});
const send = async () => {
  const result = sendStory({ story: "My landlord kept my deposit.", key: "k1" }).catch((err: Error) => err);
  await vi.runAllTimersAsync();
  return result;
};

it("opens the case the API made before it failed, by sending the same story and key again", async () => {
  sent.mockImplementationOnce(status(500, "boom")).mockImplementationOnce(ok);
  expect(await send()).toEqual(made);
  expect(sent.mock.calls.map(([, init]) => [init.headers["Idempotency-Key"], init.body])).toEqual(
    Array(2).fill(["k1", JSON.stringify({ text: "My landlord kept my deposit." })]),
  );
});

it("does the same when the connection was lost", async () => {
  sent.mockRejectedValueOnce(new TypeError("Failed to fetch")).mockImplementationOnce(ok);
  expect(await send()).toEqual(made);
});

it("tries only once more, and shows the first failure", async () => {
  sent.mockImplementationOnce(status(502, "x")).mockImplementation(status(409, "changed"));
  expect(await send()).toMatchObject({ status: 502 });
  expect(sent).toHaveBeenCalledTimes(2);
});

it("never sends it again under another account", async () => {
  sent.mockImplementationOnce(async () => {
    signIn("b");
    return Response.json({}, { status: 500 });
  });
  expect(await send()).toMatchObject({ status: 500 });
  expect(sent).toHaveBeenCalledOnce();
});

it("doesn't send again when the API refused the story", async () => {
  sent.mockImplementation(status(429, "Too many"));
  expect(await send()).toMatchObject({ status: 429, message: "Too many" });
  expect(sent).toHaveBeenCalledOnce();
});

it("sends the lawyer this client chose first, the same both times", async () => {
  useChosenLawyer.getState().choose({ id: "l1", name: "Jane", caseAreas: [], qualifiedJurisdictions: [] }, "a");
  sent.mockImplementation(async () => Response.json({}, { status: 500 }));
  await send();
  expect(sent.mock.calls.map((call) => JSON.parse(String((call as unknown as [unknown, RequestInit])[1].body)).chosenLawyerId)).toEqual(["l1", "l1"]);
  useChosenLawyer.getState().clear();
});
