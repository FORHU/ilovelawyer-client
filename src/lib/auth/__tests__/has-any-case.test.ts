import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/cases/api", () => ({ listCases: vi.fn(), pendingCases: vi.fn() }));
import { listCases, pendingCases } from "@/lib/cases/api";
import { hasAnyCase } from "../has-any-case";
import { ONBOARDING_PRIVACY_PATH, SIGNED_IN_PATH, afterSignInPath } from "../after-sign-in";
import type { Case } from "@/lib/types";

const list = vi.mocked(listCases);
const pending = vi.mocked(pendingCases);

const aCase = (id: string) => ({ id }) as Case;
const aPendingCase = (id: string) => ({ id, caseName: "Case", clientPurgeAt: "2027-01-01T00:00:00Z", clientPurgeStarted: false });

/** What the lists hold: active, archived, pending deletion. */
function lists({ active = [] as Case[], archived = [] as Case[], pendingDeletion = [] as ReturnType<typeof aPendingCase>[] } = {}) {
  list.mockImplementation((archivedOnly = false) => Promise.resolve(archivedOnly ? archived : active));
  pending.mockResolvedValue(pendingDeletion);
}

const landing = (hasCases: boolean | null) => afterSignInPath({ isNewAccount: false, hasCases, storyIntake: true, searchText: null });

describe("hasAnyCase", () => {
  beforeEach(() => {
    list.mockReset();
    pending.mockReset();
  });

  it("counts an open case without asking for the rest", async () => {
    lists({ active: [aCase("a")] });
    expect(await hasAnyCase()).toBe(true);
    expect(list).toHaveBeenCalledTimes(1);
    expect(pending).not.toHaveBeenCalled();
  });

  it("counts an archived case", async () => {
    lists({ archived: [aCase("a")] });
    expect(await hasAnyCase()).toBe(true);
    expect(pending).not.toHaveBeenCalled();
  });

  // #393: deleting every case left this client on the first-case onboarding at their next sign-in.
  it("counts a case that is only pending deletion, so a returning client lands on their cases", async () => {
    lists({ pendingDeletion: [aPendingCase("a")] });
    expect(await hasAnyCase()).toBe(true);
    expect(landing(await hasAnyCase())).toBe(SIGNED_IN_PATH);
  });

  it("has no case when every list is empty, so a client without one goes on to make it", async () => {
    lists();
    expect(await hasAnyCase()).toBe(false);
    expect(landing(await hasAnyCase())).toBe(ONBOARDING_PRIVACY_PATH);
  });

  it("can't tell when the cases couldn't be read", async () => {
    list.mockRejectedValue(new Error("offline"));
    pending.mockResolvedValue([]);
    expect(await hasAnyCase()).toBe(null);
    expect(landing(await hasAnyCase())).toBe(SIGNED_IN_PATH);
  });

  it("still says no case when only the pending list couldn't be read", async () => {
    list.mockResolvedValue([]);
    pending.mockRejectedValue(new Error("offline"));
    expect(await hasAnyCase()).toBe(false);
    expect(landing(await hasAnyCase())).toBe(ONBOARDING_PRIVACY_PATH);
  });
});
