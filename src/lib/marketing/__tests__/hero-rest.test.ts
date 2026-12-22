import { describe, expect, it } from "vitest";
import { PHONE_AUTO_CHANGES, heroAtRest } from "../hero-rest";

describe("heroAtRest", () => {
  it("rests on a phone after its last change, not while that is still on its way", () => {
    expect(heroAtRest(true, 0, null)).toBe(false);
    expect(heroAtRest(true, PHONE_AUTO_CHANGES - 1, null)).toBe(false);
    expect(heroAtRest(true, PHONE_AUTO_CHANGES, 4)).toBe(false);
    expect(heroAtRest(true, PHONE_AUTO_CHANGES, null)).toBe(true);
  });

  it("never rests by itself on a desktop, which has the pause button", () => {
    expect(heroAtRest(false, PHONE_AUTO_CHANGES * 10, null)).toBe(false);
  });
});
