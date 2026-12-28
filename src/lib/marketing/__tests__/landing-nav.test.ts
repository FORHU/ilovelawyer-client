import { describe, expect, it } from "vitest";
import { FIRST_CASE_PATH, SIGNED_IN_PATH } from "@/lib/auth/after-sign-in";
import { closesMenu, landingAccountLinks, solidHeaderStart } from "../landing-nav";
import { KR_CONTENT } from "../content/kr";
import { KR_EN_CONTENT } from "../content/kr-en";
import { UK_CONTENT } from "../content/uk";

const nav = { signIn: "로그인", start: "사건 시작하기", myCases: "내 사건" };

describe("landingAccountLinks", () => {
  it("offers Log in and sign-up to a signed-out visitor", () => {
    const [account, start] = landingAccountLinks(false, nav);
    expect(account).toEqual({ href: "/login", label: "로그인", primary: false });
    expect(start).toEqual({ href: "/signup", label: "사건 시작하기", primary: true });
  });

  it("leads a signed-in client to My cases and a new case, with no Log in", () => {
    const links = landingAccountLinks(true, nav);
    expect(links[0]).toEqual({ href: SIGNED_IN_PATH, label: "내 사건", primary: false });
    expect(links[1]).toEqual({ href: FIRST_CASE_PATH, label: "사건 시작하기", primary: true });
    expect(links.some((l) => l.href === "/login" || l.label === "로그인")).toBe(false);
  });
});

describe("solidHeaderStart", () => {
  it("turns solid at 70% of the window when the hero is the window's height", () => {
    expect(solidHeaderStart({ viewportHeight: 1000, heroBottom: 1000, headerHeight: 64 })).toBe(700);
  });

  it("turns solid before the hero's bottom passes under the header", () => {
    // A short phone window in landscape: the hero keeps its 680px minimum, but 70% of the window is
    // still sooner, so the header is solid well before the hero leaves.
    expect(solidHeaderStart({ viewportHeight: 400, heroBottom: 680, headerHeight: 64 })).toBe(280);
    // A hero shorter than 70% of the window (measured after a layout change): its edge decides.
    expect(solidHeaderStart({ viewportHeight: 1000, heroBottom: 600, headerHeight: 64 })).toBe(536);
  });

  it("falls back to the window when the hero can't be measured", () => {
    expect(solidHeaderStart({ viewportHeight: 900, heroBottom: null, headerHeight: 64 })).toBe(630);
    expect(solidHeaderStart({ viewportHeight: 900, heroBottom: Number.NaN, headerHeight: 64 })).toBe(630);
  });

  it("never asks for a negative scroll position", () => {
    expect(solidHeaderStart({ viewportHeight: 900, heroBottom: 20, headerHeight: 64 })).toBe(0);
  });
});

describe("closesMenu", () => {
  const inside = (t: unknown) => t === "menu";
  it("closes on Escape and ignores other keys", () => {
    expect(closesMenu({ type: "keydown", key: "Escape" }, inside)).toBe("escape");
    expect(closesMenu({ type: "keydown", key: "Enter" }, inside)).toBeNull();
    expect(closesMenu({ type: "keydown", key: "Tab" }, inside)).toBeNull();
  });

  it("closes on a press outside the menu, not inside it", () => {
    expect(closesMenu({ type: "pointerdown", target: "page" }, inside)).toBe("outside");
    expect(closesMenu({ type: "pointerdown", target: "menu" }, inside)).toBeNull();
  });
});

describe("landing nav copy", () => {
  it("labels My cases on every landing", () => {
    expect(KR_CONTENT.nav.myCases).toBe("내 사건");
    expect(KR_EN_CONTENT.nav.myCases).toBe("My cases");
    expect(UK_CONTENT.nav.myCases).toBe("My cases");
  });
});
