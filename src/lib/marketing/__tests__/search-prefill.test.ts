import { beforeEach, describe, expect, it } from "vitest";
import { bringsStory, clearSearchText, keepTypedStory, noteTypedStory, readSearchText, saveSearchText } from "../search-prefill";

function fakeStore() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

describe("search prefill", () => {
  let store: ReturnType<typeof fakeStore>;
  beforeEach(() => {
    store = fakeStore();
  });

  it("keeps the text, trimmed, until it is cleared", () => {
    saveSearchText("  my landlord kept my deposit ", store);
    expect(readSearchText(store)).toBe("my landlord kept my deposit");
    expect(readSearchText(store)).toBe("my landlord kept my deposit");
    clearSearchText(store);
    expect(readSearchText(store)).toBeNull();
  });

  it("treats a blank search as clearing an earlier one", () => {
    saveSearchText("an earlier search", store);
    saveSearchText("   ", store);
    expect(readSearchText(store)).toBeNull();
  });

  it("limits what it keeps", () => {
    saveSearchText("x".repeat(5000), store);
    expect(readSearchText(store)).toHaveLength(2000);
  });

  it("does nothing, without throwing, where storage is missing", () => {
    expect(() => saveSearchText("text", null)).not.toThrow();
    expect(readSearchText(null)).toBeNull();
    expect(() => clearSearchText(null)).not.toThrow();
  });

  it("survives a browser that blocks storage", () => {
    const blocked = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
      removeItem: () => {
        throw new Error("blocked");
      },
    };
    expect(() => saveSearchText("text", blocked)).not.toThrow();
    expect(readSearchText(blocked)).toBeNull();
    expect(() => clearSearchText(blocked)).not.toThrow();
  });
});

describe("the story in the hero's box", () => {
  it("goes along with whichever button starts the case", () => {
    const store = fakeStore();
    noteTypedStory("I was fired");
    keepTypedStory(store);
    expect(readSearchText(store)).toBe("I was fired");
    noteTypedStory("");
    keepTypedStory(store);
    expect(readSearchText(store)).toBeNull();
  });

  it("leaves a story kept earlier alone on a page without the box", () => {
    const store = fakeStore();
    saveSearchText("kept on the landing page", store);
    noteTypedStory(null);
    keepTypedStory(store);
    expect(readSearchText(store)).toBe("kept on the landing page");
  });
});

describe("bringsStory", () => {
  it("is a new case for the chat when a story is waiting, and leaves it waiting on the form", () => {
    const store = fakeStore();
    expect(bringsStory("chat", store)).toBe(false);
    saveSearchText("I was fired", store);
    expect(bringsStory("chat", store)).toBe(true);
    expect(bringsStory("form", store)).toBe(false);
    expect(readSearchText(store)).toBe("I was fired");
  });
});
