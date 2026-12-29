import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ChatMessage } from "@/lib/types";
import { RecordedNote } from "@/components/case/message-notes";
import { isRecordedNote } from "../recorded-note";

const message = (over: Partial<ChatMessage> = {}): ChatMessage =>
  ({ id: "a1", role: "ai", text: "Your message has been recorded.", replyStatus: null, documentIds: [], createdAt: "2026-12-28T00:00:00.000Z", ...over });

describe("the recorded note (api #926)", () => {
  it("is only an AI message the API marks as having no reply", () => {
    expect(isRecordedNote(message({ replyUnavailable: true }))).toBe(true);
    expect(isRecordedNote(message())).toBe(false);
    expect(isRecordedNote(message({ replyUnavailable: false }))).toBe(false);
    expect(isRecordedNote(message({ role: "user", replyUnavailable: true }))).toBe(false);
  });

  it("shows the API's wording as a small muted line, with no bubble or Try again", () => {
    for (const text of ["Your message has been recorded.", "메시지가 기록되었어요.", "Naitala na ang mensahe mo."]) {
      const html = renderToStaticMarkup(createElement(RecordedNote, { m: message({ text, replyUnavailable: true }) }));
      expect(html).toBe(`<p class="self-end text-right text-[12.5px] leading-[1.45] text-muted">${text}</p>`);
    }
  });
});
