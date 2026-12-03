import { afterEach, expect, it, vi } from "vitest";
import { rememberPageForPrivacy, returnFromPrivacy } from "../privacy-return";

const origin = "https://kr-client.example";
afterEach(() => vi.unstubAllGlobals());

it.each([
  [["/settings", "/privacy", "/privacy#details"], -2],
  [["/privacy"], 0],
  [["https://outside.example/page", "/privacy"], 0],
  [["/privacy", "/privacy#contents"], 0],
] as const)("returns safely from %j", (paths, expected) => {
  const entries = paths.map((path, index) => ({ index, url: new URL(path, origin).href }));
  const go = vi.fn();
  const home = vi.fn();
  vi.stubGlobal("location", new URL("/privacy", origin));
  vi.stubGlobal("window", { navigation: { currentEntry: entries.at(-1), entries: () => entries }, history: { go } });
  returnFromPrivacy(home);
  if (expected) expect(go).toHaveBeenCalledWith(expected);
  else expect(home).toHaveBeenCalledOnce();
});

it("returns to an in-app screen across contents links without the Navigation API", () => {
  vi.stubGlobal("location", new URL("/settings?tab=privacy", origin));
  rememberPageForPrivacy();
  vi.stubGlobal("location", new URL("/privacy#details", origin));
  rememberPageForPrivacy();
  vi.stubGlobal("window", { history: { length: 3 } });
  vi.stubGlobal("document", { referrer: "" });
  const replace = vi.fn();
  returnFromPrivacy(replace);
  expect(replace).toHaveBeenCalledWith("/settings?tab=privacy");
});
