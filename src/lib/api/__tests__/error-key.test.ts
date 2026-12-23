import { afterEach, expect, it, vi } from "vitest";
import { setCurrentLang, translate } from "@/lib/i18n/translate";
import { ApiError, apiFetch, errorKey } from "../fetch";

afterEach(() => {
  setCurrentLang("en");
  vi.unstubAllGlobals();
});

const failure = async (response: () => Promise<Response>) => {
  vi.stubGlobal("fetch", vi.fn(response));
  return apiFetch("/api/x", { skipAuthRefresh: true }).catch((err: unknown) => err);
};
const OURS = "Something went wrong on our side. Try again in a moment.";

it("keeps the app's own message as a key, so it can be shown in either language later", async () => {
  setCurrentLang("ko");
  const err = await failure(async () => Response.json({ message: "boom" }, { status: 500 }));
  expect((err as ApiError).message).toBe(translate("ko", OURS));
  expect(errorKey(err, "fallback")).toBe(OURS);
});

it("does the same when the API can't be reached", async () => {
  setCurrentLang("ko");
  const err = await failure(() => Promise.reject(new TypeError("Failed to fetch")));
  expect((err as ApiError).status).toBe(0);
  expect(errorKey(err, "fallback")).toBe("Couldn't reach ilovelawyer. Check your connection and try again.");
});

it("keeps the API's own words, and falls back without any", async () => {
  const err = await failure(async () => Response.json({ message: "동의가 필요합니다", code: "CONSENT_REQUIRED" }, { status: 403 }));
  expect(err).toMatchObject({ message: "동의가 필요합니다", code: "CONSENT_REQUIRED", status: 403 });
  expect(errorKey(err, "fallback")).toBe("동의가 필요합니다");
  expect(errorKey("nothing", "fallback")).toBe("fallback");
});
