import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/api/fetch", () => {
  class ApiError extends Error {
    constructor(
      message: string,
      public status: number,
      public code?: string,
      public body?: Record<string, unknown>,
    ) {
      super(message);
    }
  }
  return { apiFetch: vi.fn(), hasSessionHint: vi.fn(), refreshAccessToken: vi.fn(), ApiError };
});
import { apiFetch, ApiError } from "@/lib/api/fetch";
import { googleLogin, signup } from "../api";
import { AGE_CONFIRMATION_REQUIRED, authErrorMessage } from "../errors";
import { SITES } from "@/lib/tenant/sites";
import { translate } from "@/lib/i18n/translate";

const fetch = vi.mocked(apiFetch);
const bodyOf = (call: number) => JSON.parse(String(fetch.mock.calls[call][1]?.body));

// "I am 18 or older" at sign-up (ilovelawyer-api#771): asked on every site (KR first, then UK and
// PH), and sent to the API only when ticked.
describe("18+ confirmation at sign-up", () => {
  beforeEach(() => {
    fetch.mockReset();
    fetch.mockResolvedValue({} as never);
  });

  it("is asked on every site", () => {
    expect(SITES.KR.asksAgeConfirmation).toBe(true);
    expect(SITES.UK.asksAgeConfirmation).toBe(true);
    expect(SITES.PH.asksAgeConfirmation).toBe(true);
  });

  it("sends confirmedAdult with a password sign-up only when ticked", async () => {
    await signup({ name: "Ji-woo Kim", email: "a@b.com", password: "x", confirmedAdult: true });
    await signup({ name: "Ji-woo Kim", email: "a@b.com", password: "x", confirmedAdult: false });
    await signup({ name: "Ji-woo Kim", email: "a@b.com", password: "x" });

    expect(bodyOf(0)).toMatchObject({ acceptedTerms: true, confirmedAdult: true });
    expect(bodyOf(1)).not.toHaveProperty("confirmedAdult");
    expect(bodyOf(2)).not.toHaveProperty("confirmedAdult");
  });

  it("sends confirmedAdult with a Google sign-in only when ticked", async () => {
    await googleLogin("token", true, true);
    await googleLogin("token", true);

    expect(bodyOf(0)).toEqual({ idToken: "token", remember: true, acceptedTerms: true, confirmedAdult: true });
    expect(bodyOf(1)).toEqual({ idToken: "token", remember: true, acceptedTerms: true });
  });

  it("explains a refusal in the page's language", () => {
    const err = new ApiError("Please confirm you are 18 or older.", 400, AGE_CONFIRMATION_REQUIRED);
    const ko = (key: string) => translate("ko", key);
    expect(authErrorMessage(err, "signup", (key) => key)).toBe("Confirm that you are 18 or older to create an account.");
    expect(authErrorMessage(err, "signup", ko)).toBe("계정을 만들려면 만 18세 이상임을 확인해 주세요.");
  });
});
