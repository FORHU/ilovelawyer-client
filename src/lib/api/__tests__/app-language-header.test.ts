import { afterEach, describe, expect, it, vi } from "vitest";
import { setCurrentLang } from "@/lib/i18n/translate";
import { apiFetch } from "../fetch";

describe("the app language header", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    setCurrentLang("en");
  });

  it.each([["en"], ["ko"]] as const)("sends the language the client chose (%s) on every API call", async (lang) => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    setCurrentLang(lang);
    await apiFetch("/api/client/cases/c1/intake/refresh", { method: "POST" });
    const headers = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].headers as Record<string, string>;
    expect(headers["X-App-Language"]).toBe(lang);
    expect(headers["X-Client-App"]).toBe("user");
  });
});
