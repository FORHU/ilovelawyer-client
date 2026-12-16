import { describe, expect, it } from "vitest";
import { askAbout, itemChips, withoutAbout, type AskTarget } from "../chat-items";

const lease: AskTarget = { key: "doc-1", title: "Signed lease 2024.pdf", documentId: "doc-1" };
const deposit: AskTarget = { key: "missing:m1", title: "Deposit receipt" };
const hearing: AskTarget = { key: "date:e1", title: "Small claims hearing" };
const smith: AskTarget = { key: "entity:smith", title: "John Smith" };

describe("askAbout", () => {
  it("sends a document's id with the question as typed", () => {
    expect(askAbout(lease, "  When does it end? ")).toEqual({ text: "When does it end?", documentIds: ["doc-1"] });
  });

  it("names an item that isn't a document in the text", () => {
    expect(askAbout(deposit, "Do I need this?")).toEqual({ text: "[About: Deposit receipt] Do I need this?", documentIds: [] });
  });

  it("leaves the question alone with nothing picked", () => {
    expect(askAbout(null, " Hi ")).toEqual({ text: "Hi", documentIds: [] });
  });

  it("asks nothing when nothing was typed about an item that isn't a document", () => {
    expect(askAbout(deposit, "   ")).toEqual({ text: "", documentIds: [] });
  });
});

describe("itemChips", () => {
  const items = [lease, deposit, hearing, smith];

  it("gives a chip for each document the message carries", () => {
    expect(itemChips({ text: "Here it is", documentIds: ["doc-1"] }, items)).toEqual([lease]);
  });

  it("gives a chip for a title named in the text, in the order they appear", () => {
    expect(itemChips({ text: "Before the small claims hearing, find the deposit receipt.", documentIds: [] }, items)).toEqual([hearing, deposit]);
  });

  it("gives no chip for a title two items share", () => {
    const twin: AskTarget = { key: "doc-2", title: "Deposit receipt", documentId: "doc-2" };
    expect(itemChips({ text: "The deposit receipt matters.", documentIds: [] }, [...items, twin])).toEqual([]);
  });

  it("ignores titles shorter than six characters", () => {
    const short: AskTarget = { key: "entity:ann", title: "Ann" };
    expect(itemChips({ text: "Ann signed it.", documentIds: [] }, [short])).toEqual([]);
  });

  it("gives each item one chip", () => {
    expect(itemChips({ text: "Signed lease 2024.pdf says so.", documentIds: ["doc-1"] }, items)).toEqual([lease]);
  });

  it("skips a document id that is not on the map", () => {
    expect(itemChips({ text: "", documentIds: ["gone"] }, items)).toEqual([]);
  });
});

describe("withoutAbout", () => {
  it("drops the item mark a question about an item starts with", () => {
    expect(withoutAbout("[About: Deposit receipt] Do I need this?")).toBe("Do I need this?");
  });

  it("leaves any other text as it is", () => {
    expect(withoutAbout("What about [About: x] here?")).toBe("What about [About: x] here?");
  });
});
