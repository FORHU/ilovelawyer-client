import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/fetch";
import { deleteNowErrorText } from "../pending-cases";

const t = (text: string) => text;

describe("Delete now from Pending deletion (#913)", () => {
  it("says the case is still pending deletion when its chats couldn't be erased", () => {
    // apiFetch has already swapped the 503's own text for the generic one.
    const err = new ApiError("Something went wrong on our side. Try again in a moment.", 503, "CASE_ERASURE_UNAVAILABLE");
    expect(deleteNowErrorText(err, t)).toBe("We couldn't delete this case right now. It's still pending deletion, and you can try again later.");
  });

  it("passes any other failure through as it came", () => {
    expect(deleteNowErrorText(new ApiError("Case not found", 404), t)).toBe("Case not found");
    expect(deleteNowErrorText(new Error("Network error"), t)).toBe("Network error");
  });

  it("is translated", async () => {
    const ko = (await import("@/locales/ko/cases.json")).default as Record<string, string>;
    expect(ko["We couldn't delete this case right now. It's still pending deletion, and you can try again later."]).toBeTruthy();
  });
});
