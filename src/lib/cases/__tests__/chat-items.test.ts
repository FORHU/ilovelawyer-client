import { describe, expect, it } from "vitest";
import { aboutOf, askAbout, canAsk, documentsToSend, itemChips, unreadTarget, withoutAbout, type AskTarget } from "../chat-items";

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

describe("review fixes", () => {
  it("keeps a closing bracket in a title from ending the mark", () => {
    const odd: AskTarget = { key: "missing:m2", title: "Bill [March] copy" };
    const { text } = askAbout(odd, "Where is it?");
    expect(aboutOf(text)).toBe("Bill (March) copy");
    expect(withoutAbout(text)).toBe("Where is it?");
  });

  it("reads the item a question was about", () => {
    expect(aboutOf("[About: Rent] When is this due?")).toBe("Rent");
    expect(aboutOf("When is this due?")).toBeNull();
  });

  it("gives a chip for the item a question was about, however short its title", () => {
    const rent: AskTarget = { key: "date:e2", title: "Rent" };
    expect(itemChips({ text: "[About: Rent] When is this due?", documentIds: [] }, [rent])).toEqual([rent]);
  });

  it("gives no chip for the asked-about title when two items share it", () => {
    const a: AskTarget = { key: "missing:a", title: "Bank statement" };
    const b: AskTarget = { key: "missing:b", title: "Bank statement" };
    expect(itemChips({ text: "[About: Bank statement] Which one?", documentIds: [] }, [a, b])).toEqual([]);
  });

  it("matches a title only as whole words", () => {
    const landlord: AskTarget = { key: "entity:landlord", title: "Landlord" };
    const kim: AskTarget = { key: "entity:kim", title: "Kim Min" };
    expect(itemChips({ text: "Most landlords do this. Kim Minjun agreed.", documentIds: [] }, [landlord, kim])).toEqual([]);
    expect(itemChips({ text: "Your landlord, Kim Min, agreed.", documentIds: [] }, [landlord, kim])).toEqual([landlord, kim]);
  });

  it("says when the document asked about is not read yet", () => {
    const statusOf = new Map([["doc-1", "PENDING" as const], ["doc-2", "FAILED" as const], ["doc-3", "READY" as const]]);
    expect(unreadTarget(lease, statusOf)).toBe("PENDING");
    expect(unreadTarget({ ...lease, documentId: "doc-2" }, statusOf)).toBe("FAILED");
    expect(unreadTarget({ ...lease, documentId: "doc-3" }, statusOf)).toBeNull();
    expect(unreadTarget(deposit, statusOf)).toBeNull();
    expect(unreadTarget(null, statusOf)).toBeNull();
  });

  it("sends the asked document first, with the attached ones, up to the cap", () => {
    expect(documentsToSend(["a"], ["b", "a", "c"], 5)).toEqual(["a", "b", "c"]);
  });

  it("refuses rather than drop a file over the cap", () => {
    expect(documentsToSend(["a"], ["b", "c", "d", "e", "f"], 5)).toBeNull();
  });
});

describe("canAsk", () => {
  const none = { text: "", target: null, attachedCount: 0, attachmentPending: false };
  it("needs a question for a map item, even a document", () => {
    expect(canAsk({ ...none, target: lease })).toBe(false);
    expect(canAsk({ ...none, target: lease, text: "  " })).toBe(false);
    expect(canAsk({ ...none, target: lease, text: "What does it say?" })).toBe(true);
    expect(canAsk({ ...none, target: deposit, text: "Where is it?" })).toBe(true);
  });
  it("doesn't let an added file carry a map item without a question", () => {
    expect(canAsk({ ...none, target: lease, attachedCount: 1 })).toBe(false);
  });
  it("sends a file added to the box on its own", () => {
    expect(canAsk({ ...none, attachedCount: 1 })).toBe(true);
    expect(canAsk(none)).toBe(false);
  });
  it("waits for an upload still going", () => {
    expect(canAsk({ ...none, text: "Hello", attachmentPending: true })).toBe(false);
  });
});
