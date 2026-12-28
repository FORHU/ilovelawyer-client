import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
import { useStory, type StoryController } from "../use-story";

const { consent, submit } = vi.hoisted(() => ({
  consent: vi.fn<(opts: { onUseForm: () => void }) => Promise<boolean>>(),
  submit: vi.fn(),
}));
vi.mock("@/components/site/site-provider", () => ({ useSite: () => ({ code: "KR" }) }));
vi.mock("@/components/site/language-provider", () => ({ useT: () => (value: string) => value }));
vi.mock("@/lib/consent/sensitive-info", () => ({ useSensitiveInfoGate: () => consent }));
vi.mock("@/lib/consent/kr-ai-query", () => ({ useKrAiTransferNotice: () => ({ data: null }) }));
vi.mock("@/lib/use-online", () => ({ useOnline: () => true }));
vi.mock("@/lib/voice/use-live-dictation", () => ({ useLiveDictation: () => ({ phase: "idle" }) }));
vi.mock("@/lib/cases/story", async (load) => ({
  ...(await load<typeof import("@/lib/cases/story")>()),
  useStartStoryMutation: () => ({ mutate: submit }),
  useCorrectStoryMutation: () => ({}),
  useFileStoryMutation: () => ({ isPending: false }),
  useRefreshStoryCase: () => vi.fn(),
  useStoryIntakeQuery: () => ({}),
  useStoryFactsQuery: () => ({}),
}));
const narrative = "My landlord kept my deposit.";
function story() {
  const manual = vi.fn(() => true);
  let controller!: StoryController;
  function Screen() {
    controller = useStory({ initialText: narrative, onManualStory: manual, onUseForm: vi.fn(), onCreated: vi.fn() });
    return null;
  }
  renderToString(createElement(Screen));
  return { controller, manual };
}
beforeEach(() => vi.clearAllMocks());

it("keeps Continue on the AI consent path when the KR notice is pending", async () => {
  consent.mockResolvedValue(false);
  const { controller, manual } = story();
  controller.send();
  await Promise.resolve();
  expect(consent).toHaveBeenCalledOnce();
  expect(submit).not.toHaveBeenCalled();
  expect(manual).not.toHaveBeenCalled();
});

it("submits the typed story when the AI gate grants access", async () => {
  consent.mockResolvedValue(true);
  const { controller, manual } = story();
  controller.send();
  await Promise.resolve();
  expect(submit).toHaveBeenCalledWith({ story: narrative, key: expect.any(String) }, expect.any(Object));
  expect(manual).not.toHaveBeenCalled();
});

it("takes the narrative to the manual form only on an explicit choice", async () => {
  consent.mockImplementation(async ({ onUseForm }) => { onUseForm(); return false; });
  const { controller, manual } = story();
  controller.send();
  await Promise.resolve();
  expect(manual).toHaveBeenCalledExactlyOnceWith(narrative);
  expect(submit).not.toHaveBeenCalled();
});

it("sends the same story again with the same key after a failure, and a new one after an answer", async () => {
  consent.mockResolvedValue(true);
  const { controller } = story();
  const press = async () => {
    controller.send();
    await Promise.resolve();
    return submit.mock.lastCall as [{ key: string }, { onSuccess: (started: unknown) => void }];
  };
  const [first] = await press();
  const [again, { onSuccess }] = await press();
  expect(again.key).toBe(first.key);
  onSuccess({ case: null, messageId: "m", accountMessages: [] });
  const [next] = await press();
  expect(next.key).not.toBe(first.key);
});
