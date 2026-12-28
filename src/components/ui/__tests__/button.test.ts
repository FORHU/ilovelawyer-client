import { describe, expect, it } from "vitest";
import { buttonClass } from "../button";

describe("buttonClass", () => {
  it("gives the tall sizes readable text on a phone", () => {
    for (const size of ["lg", "xl"] as const) {
      expect(buttonClass("primary", size)).toContain("max-md:text-[14px]");
      for (const variant of ["dark", "soft", "quiet"] as const) expect(buttonClass(variant, size)).toContain("max-md:!text-[15px]");
    }
  });

  it("leaves the smaller sizes as they are", () => {
    for (const size of ["sm", "md"] as const) expect(buttonClass("dark", size)).not.toContain("max-md:");
  });
});
