import { describe, expect, it } from "vitest";
import { composeNotes, notesText } from "../notes";

describe("notesText", () => {
  it("shows what the client wrote without the saved labels", () => {
    expect(notesText(composeNotes({ happened: "해고를 당했습니다", wants: "복직" }))).toBe("해고를 당했습니다\n\n복직");
    expect(notesText(composeNotes({ happened: "", wants: "복직" }))).toBe("복직");
  });

  it("keeps notes that have no labels as they are", () => {
    expect(notesText("Dismissed last week.")).toBe("Dismissed last week.");
    expect(notesText("")).toBe("");
  });
});
