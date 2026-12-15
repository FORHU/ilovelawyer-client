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
import { updateRequiredPassword } from "../api";
import { AGE_CONFIRMATION_REQUIRED, authErrorMessage, isPasswordUpdateRequired } from "../errors";
import { translate } from "@/lib/i18n/translate";

const fetch = vi.mocked(apiFetch);

// A sign-in whose password predates the current policy (a bare 428 from login) is finished on the
// Sign In page with a new password (ilovelawyer-client#339), not sent to Recover.
describe("required password update", () => {
  beforeEach(() => {
    fetch.mockReset();
    fetch.mockResolvedValue({} as never);
  });

  it("is a bare 428 only: coded 428s are Google's Terms and 18+ steps", () => {
    expect(isPasswordUpdateRequired(new ApiError("Password update required", 428))).toBe(true);
    expect(isPasswordUpdateRequired(new ApiError("Please confirm you are 18 or older.", 428, AGE_CONFIRMATION_REQUIRED))).toBe(false);
    expect(isPasswordUpdateRequired(new ApiError("Email not verified", 403))).toBe(false);
    expect(isPasswordUpdateRequired(new Error("offline"))).toBe(false);
  });

  it("posts the current and new password, with the email normalized", async () => {
    await updateRequiredPassword({ email: "  Jane@Firm.com ", currentPassword: "old", newPassword: "New-password-2!", remember: true });

    expect(fetch).toHaveBeenCalledTimes(1);
    const [path, init] = fetch.mock.calls[0];
    expect(path).toBe("/api/auth/update-required-password");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({
      email: "jane@firm.com",
      currentPassword: "old",
      newPassword: "New-password-2!",
      remember: true,
    });
  });

  it("explains a stale password in the page's language", () => {
    const ko = (key: string) => translate("ko", key);
    const changed = new ApiError("Invalid email or password", 401);
    const done = new ApiError("Password update was not required for this account", 409);

    expect(authErrorMessage(changed, "update", (key) => key)).toBe("Your password was changed in the meantime. Sign in again.");
    expect(authErrorMessage(done, "update", (key) => key)).toBe("Your password is already updated. Sign in with it.");
    expect(authErrorMessage(changed, "update", ko)).toBe("그 사이 비밀번호가 변경되었습니다. 다시 로그인하세요.");
    expect(authErrorMessage(done, "update", ko)).toBe("비밀번호가 이미 변경되었습니다. 변경한 비밀번호로 로그인하세요.");
  });
});
