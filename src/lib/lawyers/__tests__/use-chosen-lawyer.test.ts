import { QueryClient, QueryClientProvider, QueryObserver } from "@tanstack/react-query";
import { createElement, type ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LawyerSuggestion } from "@/components/case/lawyer-suggestion";
import { ApiError } from "@/lib/api/fetch";
import { useSession } from "@/lib/auth/session";
import { caseKeys } from "@/lib/cases/queries";
import { useToasts } from "@/lib/toast";
import type { Case } from "@/lib/types";
import { useChosenLawyer, type ChosenLawyer } from "../chosen-lawyer";
import { useCreateLawyerRequestMutation } from "@/lib/lawyer-requests/api";
import { handOverRefused, handOverStep, useCaseLawyer, useDropChosenLawyer } from "../use-chosen-lawyer";

const { navigate, choose, read } = vi.hoisted(() => ({ navigate: vi.fn(), choose: vi.fn(), read: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: navigate }) }));
vi.mock("@/lib/cases/api", async (original) => ({ ...(await original<object>()), chooseCaseLawyer: choose, getCase: read }));
vi.mock("@/lib/cases/readiness", () => ({
  lawyerKind: () => "a lawyer",
  useLawyerReadinessQuery: () => ({ data: { enabled: false, ready: false, unavailable: false, blockedBy: null, criteria: [] } }),
}));

const JANE: ChosenLawyer = { id: "l1", name: "Jane Smith", caseAreas: ["EMPLOYMENT"], qualifiedJurisdictions: ["Scotland"] };
const KIM: ChosenLawyer = { ...JANE, id: "l2", name: "Kim Lee" };
const theCase = (chosenLawyer?: ChosenLawyer | null) =>
  ({ id: "c1", title: "Wages", areas: [{ code: "EMPLOYMENT", name: "Employment" }], ukJurisdiction: "Scotland", documents: [], chosenLawyer }) as unknown as Case;

let client: QueryClient;
const detail = () => client.getQueryData<Case>(caseKeys.detail("u1", "c1"));
const load = (c: Case) => client.setQueryData(caseKeys.detail("u1", "c1"), c);
/** A server render reads a store's first state, so that's given what the store holds now. */
function render(node: ReactNode) {
  for (const store of [useSession, useChosenLawyer]) Object.assign(store.getInitialState(), store.getState());
  return renderToString(createElement(QueryClientProvider, { client }, node));
}
function hook<T>(use: () => T): T {
  let value!: T;
  render(createElement(function Screen() {
    value = use();
    return null;
  }));
  return value;
}
const suggestion = () => render(createElement(LawyerSuggestion, { caseId: "c1", latestAnswerId: "m1" }));

beforeEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
  client = new QueryClient();
  useSession.getState().setSession({ id: "u1", role: "USER", username: "u", email: "u@example.test", name: null }, "token");
  useChosenLawyer.setState({ pending: null, byCase: {} });
  useToasts.setState({ toasts: [] });
});

describe("the lawyer chosen for a case", () => {
  it("is the API's, before one this browser still holds", () => {
    expect(hook(() => useCaseLawyer("c1"))).toBeUndefined();
    load(theCase(null));
    expect(hook(() => useCaseLawyer("c1"))).toBeNull();
    useChosenLawyer.setState({ byCase: { c1: KIM } });
    expect(hook(() => useCaseLawyer("c1"))).toEqual(KIM);
    load(theCase(JANE));
    expect(hook(() => useCaseLawyer("c1"))).toEqual(JANE);
  });

  it("is offered by name with nothing held in this browser, never the generic offer", () => {
    expect(suggestion()).toBe("");
    load(theCase(JANE));
    expect(suggestion()).toContain("Your case is ready for Jane");
    expect(suggestion()).not.toContain("Want a lawyer to look at this case?");
    load(theCase(null));
    expect(suggestion()).toContain("Want a lawyer to look at this case?");
  });
});

describe("going another way", () => {
  it("takes the lawyer off the case first, here and on the API", async () => {
    load(theCase(JANE));
    useChosenLawyer.setState({ byCase: { c1: JANE } });
    choose.mockResolvedValue(theCase(null));
    navigate.mockImplementation(() => expect(detail()?.chosenLawyer).toBeNull());
    await hook(() => useDropChosenLawyer("c1")).pickAnother();
    expect(choose).toHaveBeenCalledExactlyOnceWith("c1", null);
    expect(navigate).toHaveBeenCalledExactlyOnceWith("/lawyers");
    expect(useChosenLawyer.getState().byCase).toEqual({});
  });

  it("keeps the lawyer and says so when the API can't", async () => {
    load(theCase(JANE));
    choose.mockRejectedValue(new ApiError("", 500));
    const open = vi.fn();
    await hook(() => useDropChosenLawyer("c1")).matchMe(open);
    expect(open).not.toHaveBeenCalled();
    expect(detail()?.chosenLawyer).toEqual(JANE);
    expect(useToasts.getState().toasts).toHaveLength(1);
  });

  it("only forgets them here with an API that doesn't keep them", async () => {
    load(theCase());
    useChosenLawyer.setState({ byCase: { c1: JANE } });
    const open = vi.fn();
    await hook(() => useDropChosenLawyer("c1")).matchMe(open);
    expect(choose).not.toHaveBeenCalled();
    expect(open).toHaveBeenCalledOnce();
    expect(useChosenLawyer.getState().byCase).toEqual({});
  });
});

describe("what the API has, against a slower read", () => {
  it("isn't undone by a read of the case that began before the change", async () => {
    load(theCase(JANE));
    choose.mockResolvedValue(theCase(null));
    const answers: ((c: Case) => void)[] = [];
    read.mockImplementation(() => new Promise((resolve) => answers.push(resolve)));
    const observer = new QueryObserver<Case>(client, { queryKey: caseKeys.detail("u1", "c1"), queryFn: read, staleTime: Infinity });
    const stop = observer.subscribe(() => {});
    void observer.refetch();
    await hook(() => useDropChosenLawyer("c1")).pickAnother();
    expect(answers).toHaveLength(2);
    answers[0](theCase(JANE));
    await new Promise((r) => setTimeout(r));
    expect(detail()?.chosenLawyer).toBeNull();
    answers[1](theCase(null));
    await new Promise((r) => setTimeout(r));
    expect(detail()?.chosenLawyer).toBeNull();
    stop();
  });

  it("drops them once a request is sent", async () => {
    load(theCase(JANE));
    useChosenLawyer.setState({ byCase: { c1: JANE } });
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ id: "r1", caseId: "c1", status: "ROUTED" })));
    await hook(() => useCreateLawyerRequestMutation("c1")).mutateAsync({ consentVersion: "v1" } as never);
    expect(detail()?.chosenLawyer).toBeNull();
    expect(useChosenLawyer.getState().byCase).toEqual({});
  });
});

describe("handing over one this browser holds", () => {
  it("sends them only when the API can keep them and has nobody", () => {
    expect(handOverStep(undefined, null)).toBeNull();
    expect(handOverStep(JANE, undefined)).toBeNull();
    expect(handOverStep(JANE, null)).toBe("send");
    expect(handOverStep(JANE, KIM)).toBe("forget");
  });

  it("gives up only when the API refuses them, not when it fails", () => {
    expect([404, 409, 500, 503].map((status) => handOverRefused(new ApiError("", status)))).toEqual([true, true, false, false]);
    expect(handOverRefused(new TypeError("offline"))).toBe(false);
  });
});
