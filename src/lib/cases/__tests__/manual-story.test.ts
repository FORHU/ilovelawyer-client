import { describe, expect, it } from "vitest";
import { addStoryToNotes, composeNotes, KR_HAPPENED_MAX, NOTES_FIELD_MAX } from "../notes";
import { STORY_MAX_LENGTH } from "../story";

describe("manual story handoff", () => {
  it("preserves a full story, existing notes and line breaks across repeat clicks", () => {
    const story = "기존 보증금\n\n".padEnd(STORY_MAX_LENGTH, "가");
    const previous = "Notes already in the form";
    const combined = `${previous}\n\n${story}`;
    expect(addStoryToNotes("", story)).toBe(story);
    expect(addStoryToNotes(previous, story)).toBe(combined);
    expect(addStoryToNotes(combined, story)).toBe(combined);
    expect(addStoryToNotes(previous, "")).toBe(previous);
  });

  it("keeps both fields within the KR API limit and refuses to truncate an existing draft", () => {
    const happened = "x".repeat(KR_HAPPENED_MAX);
    expect(composeNotes({ happened, wants: "y".repeat(NOTES_FIELD_MAX) })).toHaveLength(12000);
    expect(addStoryToNotes(happened, "more")).toBeNull();
  });
});
