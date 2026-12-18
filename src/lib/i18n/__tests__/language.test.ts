import { describe, expect, it } from "vitest";
import { readLangCookie } from "../language";

describe("readLangCookie", () => {
  it("takes the language ilovelawyer.com passed on, until this site's own switch is used", () => {
    expect(readLangCookie("gw-lang=en")).toBe("en");
    expect(readLangCookie("gw-lang=en; lang=ko")).toBe("ko");
    expect(readLangCookie("other=1")).toBeNull();
  });
});
