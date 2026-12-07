import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { googleLink, googleLogin, login, verifyOtp, resetPassword } from "@/lib/auth/api";

// Every sign-in call gets the refresh cookie back, and the reload that resumes the session
// (/api/auth/refresh) reads it from the client's own host. A sign-in sent straight to the API's
// origin leaves the cookie on the API's host instead, and the next page load is signed out
// (ilovelawyer-client#290). So each one has to go same-origin, through next.config.ts's rewrite.
describe("sign-in calls go through the client's own origin", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(new Response(JSON.stringify({}), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  const calls: [string, () => Promise<unknown>][] = [
    ["password sign-in", () => login({ email: "a@b.c", password: "x", remember: true })],
    ["sign-up code", () => verifyOtp("a@b.c", "123456")],
    ["password reset", () => resetPassword("token", "x")],
    ["Google sign-in", () => googleLogin("id-token", true)],
    ["Google link", () => googleLink("id-token", "x", true)],
  ];

  it.each(calls)("%s", async (_name, call) => {
    await call();
    const url = String(fetchMock.mock.calls[0][0]);
    expect(url.startsWith("/api/auth/")).toBe(true);
  });
});
