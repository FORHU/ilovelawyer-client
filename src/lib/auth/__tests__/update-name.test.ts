import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSession, type SessionUser } from "../session";

const mutation = vi.hoisted(() => ({ options: null as null | { mutationFn: (name: string) => Promise<SessionUser>; onSuccess: (user: SessionUser) => void } }));
vi.mock("@tanstack/react-query", () => ({
  useMutation: (options: typeof mutation.options) => { mutation.options = options; return {}; },
  useQuery: () => ({}),
  useQueryClient: () => ({}),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), info: vi.fn() } }));

import { useUpdateNameMutation } from "../mutations";

const user: SessionUser = { id: "u1", username: "kr2", email: "kr2@example.test", name: "Old", role: "USER", privacyNoticeNeedsReview: true };

describe("useUpdateNameMutation", () => {
  beforeEach(() => {
    useSession.getState().setSession(user, "token");
    useUpdateNameMutation();
  });
  afterEach(() => vi.unstubAllGlobals());

  it("sends only the name", async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ ...user, name: "New" }), { status: 200 }));
    vi.stubGlobal("fetch", fetch);
    await mutation.options!.mutationFn("New");
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("/api/users/me");
    expect(init.method).toBe("PATCH");
    expect(init.body).toBe('{"name":"New"}');
  });

  it("updates the signed-in name and keeps what the answer leaves out", () => {
    const { privacyNoticeNeedsReview, ...answer } = user;
    expect(privacyNoticeNeedsReview).toBe(true);
    mutation.options!.onSuccess({ ...answer, name: "New" });
    expect(useSession.getState().user).toEqual({ ...user, name: "New" });
  });

  it("ignores an answer for an account that is no longer signed in", () => {
    mutation.options!.onSuccess({ ...user, id: "u0", name: "New" });
    expect(useSession.getState().user?.name).toBe("Old");
  });
});
