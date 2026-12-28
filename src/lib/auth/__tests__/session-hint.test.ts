import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const refreshAccessToken = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/fetch", async (original) => ({ ...(await original<object>()), refreshAccessToken }));

import { ApiError } from "@/lib/api/fetch";
import { restoreSession } from "../api";
import { useSession } from "../session";
import { hasSessionCookie, seemsSignedIn } from "../session-hint";

describe("hasSessionCookie", () => {
  it("finds the flag among other cookies", () => {
    expect(hasSessionCookie("hasSession=1")).toBe(true);
    expect(hasSessionCookie("lang=ko; hasSession=1; theme=dark")).toBe(true);
  });

  it("isn't fooled by a missing, cleared or similarly named cookie", () => {
    for (const cookies of [null, undefined, "", "lang=ko", "hasSession=", "hasSession=0", "wasHasSession=1", "x=hasSession=1"]) {
      expect(hasSessionCookie(cookies)).toBe(false);
    }
  });
});

describe("seemsSignedIn", () => {
  it("goes by the flag until the session is checked, then by the session", () => {
    expect([seemsSignedIn("unknown", true), seemsSignedIn("unknown", false)]).toEqual([true, false]);
    expect([seemsSignedIn("signedOut", true), seemsSignedIn("signedIn", false)]).toEqual([false, true]);
  });
});

describe("restoreSession with a flag but no usable session", () => {
  const ended = new ApiError("Your session has ended. Sign in again.", 401);
  let doc: { cookie: string };
  beforeEach(() => {
    doc = { cookie: "hasSession=1" };
    vi.stubGlobal("document", doc);
    useSession.setState({ status: "unknown", user: null, accessToken: null });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("drops the flag when the API refuses the session", async () => {
    refreshAccessToken.mockRejectedValueOnce(ended).mockRejectedValueOnce(ended);
    await restoreSession();
    expect(useSession.getState().status).toBe("signedOut");
    expect(doc.cookie).toMatch(/^hasSession=;.*Max-Age=0/);
  });

  it("asks once more, in case another tab has just signed in", async () => {
    refreshAccessToken.mockRejectedValueOnce(ended).mockResolvedValueOnce("token");
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ id: "u1" })));
    await restoreSession();
    expect(useSession.getState()).toMatchObject({ status: "signedIn", user: { id: "u1" } });
    expect(doc.cookie).toBe("hasSession=1");
  });

  it("leaves a sign-in made on this page meanwhile alone", async () => {
    refreshAccessToken.mockRejectedValueOnce(ended).mockImplementationOnce(async () => {
      useSession.setState({ status: "signedIn", accessToken: "new" });
      throw ended;
    });
    await restoreSession();
    expect(useSession.getState().status).toBe("signedIn");
    expect(doc.cookie).toBe("hasSession=1");
  });

  it("keeps it when the API couldn't be reached or failed: the session may be fine", async () => {
    for (const error of [new ApiError("down", 503), new TypeError("Failed to fetch")]) {
      useSession.setState({ status: "unknown" });
      refreshAccessToken.mockRejectedValueOnce(error);
      await restoreSession();
      expect(useSession.getState().status).toBe("signedOut");
      expect(doc.cookie).toBe("hasSession=1");
    }
  });
});
