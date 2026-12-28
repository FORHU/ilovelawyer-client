import { afterEach, expect, it, vi } from "vitest";
import { rememberPageForLegal, returnFromLegal } from "../legal-return";

const origin = "https://kr-client.example";
afterEach(() => vi.unstubAllGlobals());

it.each([
  ["/privacy", ["/settings", "/privacy", "/privacy#details"], -2],
  ["/privacy", ["/privacy"], 0],
  ["/privacy", ["https://outside.example/page", "/privacy"], 0],
  ["/privacy", ["/privacy", "/privacy#contents"], 0],
  ["/terms", ["/", "/terms"], -1],
  ["/terms", ["/signup", "/terms", "/terms#your-account"], -2],
  ["/terms", ["/terms"], 0],
  ["/terms", ["https://outside.example/page", "/terms"], 0],
  ["/refunds", ["/cases/1?tab=billing", "/refunds", "/refunds#contents"], -2],
  ["/refunds", ["/refunds"], 0],
  // The legal pages link to each other: Back skips them all, back to the page before the first.
  ["/privacy", ["/settings", "/terms", "/privacy"], -2],
  ["/terms", ["/", "/terms", "/privacy", "/refunds", "/terms#contents"], -4],
  ["/privacy", ["/terms", "/privacy"], 0],
] as const)("returns safely from %s after %j", (page, paths, expected) => {
  const entries = paths.map((path, index) => ({ index, url: new URL(path, origin).href }));
  const go = vi.fn();
  const home = vi.fn();
  vi.stubGlobal("location", new URL(page, origin));
  vi.stubGlobal("window", { navigation: { currentEntry: entries.at(-1), entries: () => entries }, history: { go } });
  returnFromLegal(home);
  if (expected) expect(go).toHaveBeenCalledWith(expected);
  else expect(home).toHaveBeenCalledWith("/");
});

it.each(["/privacy", "/terms", "/refunds"])("returns from %s to an in-app screen across contents links without the Navigation API", (page) => {
  vi.stubGlobal("location", new URL("/settings?tab=privacy", origin));
  rememberPageForLegal();
  vi.stubGlobal("location", new URL(`${page}#details`, origin));
  rememberPageForLegal();
  vi.stubGlobal("window", { history: { length: 3 } });
  vi.stubGlobal("document", { referrer: "" });
  const replace = vi.fn();
  returnFromLegal(replace);
  expect(replace).toHaveBeenCalledWith("/settings?tab=privacy");
});

it("skips the other legal pages without the Navigation API", () => {
  vi.stubGlobal("location", new URL("/login", origin));
  rememberPageForLegal();
  for (const page of ["/terms", "/privacy", "/refunds"]) {
    vi.stubGlobal("location", new URL(page, origin));
    rememberPageForLegal();
  }
  vi.stubGlobal("window", { history: { length: 5 } });
  vi.stubGlobal("document", { referrer: "" });
  const replace = vi.fn();
  returnFromLegal(replace);
  expect(replace).toHaveBeenCalledWith("/login");
});

it("goes home from a legal-page referrer when nothing else was remembered", async () => {
  vi.resetModules();
  const fresh = await import("../legal-return");
  vi.stubGlobal("location", new URL("/terms", origin));
  vi.stubGlobal("window", { history: { length: 2 } });
  vi.stubGlobal("document", { referrer: new URL("/privacy", origin).href });
  const replace = vi.fn();
  fresh.returnFromLegal(replace);
  expect(replace).toHaveBeenCalledWith("/");
});
