import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CaseIntake } from "@/lib/types";
import { refetchInAppLanguage } from "../app-language";
import { caseKeys, fetchIntake, isIntakeBusy } from "../queries";
import * as api from "../api";

vi.mock("../api", async (original) => ({ ...(await original<typeof import("../api")>()), getIntake: vi.fn() }));

const client = () => new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
const intake = (fields: Partial<CaseIntake>) => ({ status: "READY", ...fields }) as CaseIntake;

describe("the case in the app's language (api#932)", () => {
  afterEach(() => vi.clearAllMocks());

  it("asks again for the title and Overview after a switch, and for nothing else", async () => {
    const queryClient = client();
    const keys = [caseKeys.list("u"), caseKeys.archived("u"), caseKeys.detail("u", "c"), caseKeys.intake("u", "c")];
    const others = [caseKeys.messages("u", "c"), caseKeys.documentFolders("u", "c"), ["questions", "c"]];
    for (const key of [...keys, ...others]) queryClient.setQueryData(key, "old");
    await refetchInAppLanguage(queryClient);
    expect(keys.map((key) => queryClient.getQueryState(key)?.isInvalidated)).toEqual([true, true, true, true]);
    expect(others.map((key) => queryClient.getQueryState(key)?.isInvalidated)).toEqual([false, false, false]);
    expect(queryClient.getQueryData(keys[3])).toBe("old");
  });

  it("drops an answer still on its way in the old language, even the first one", async () => {
    const queryClient = client();
    let lang = "en";
    const answers: ((value: string) => void)[] = [];
    const observer = new QueryObserver(queryClient, {
      queryKey: caseKeys.intake("u", "c"),
      queryFn: () => new Promise<string>((resolve) => { const asked = lang; answers.push(() => resolve(asked)); }),
    });
    const stop = observer.subscribe(() => {});
    lang = "ko";
    const switched = refetchInAppLanguage(queryClient);
    await vi.waitFor(() => expect(answers).toHaveLength(2));
    answers.forEach((answer) => answer(""));
    await switched;
    expect(observer.getCurrentResult().data).toBe("ko");
    stop();
  });

  it("keeps checking while the text is translated, then asks for the title again once", async () => {
    expect([intake({ translation: "PENDING" }), intake({ status: "RUNNING" }), intake({}), intake({ translation: "FAILED" }), undefined].map(isIntakeBusy)).toEqual([true, true, false, false, false]);
    const queryClient = client();
    queryClient.setQueryData(caseKeys.detail("u", "c"), "case");
    queryClient.setQueryData(caseKeys.intake("u", "c"), intake({ translation: "PENDING" }));
    const invalidated = () => queryClient.getQueryState(caseKeys.detail("u", "c"))?.isInvalidated;
    vi.mocked(api.getIntake).mockResolvedValueOnce(intake({ translation: "PENDING" }));
    await fetchIntake(queryClient, "u", "c");
    expect(invalidated()).toBe(false);
    // One that failed in part may still have translated the title.
    vi.mocked(api.getIntake).mockResolvedValueOnce(intake({ translation: "FAILED" }));
    await fetchIntake(queryClient, "u", "c");
    expect(invalidated()).toBe(true);
  });
});
