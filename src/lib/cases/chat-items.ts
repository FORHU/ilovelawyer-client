/** Map items in the Graph tab's chat: what a question about one sends, and which items a message names. */

import type { DocumentStatus } from "@/lib/types";

/** An item on the map the chat can be asked about: a document, a date, a missing item or a name. */
export interface AskTarget {
  /** The item's key on the canvas. */
  key: string;
  title: string;
  /** Set for a document, which goes with the message so the AI reads it. */
  documentId?: string;
}

/** Titles shorter than this are too likely to match an ordinary word. */
const MIN_TITLE_LENGTH = 6;

const ABOUT_MARK = /^\[About: ([^\]]*)\] /;

/** Whether the chat bar can send: a question about a map item needs the question itself (with nothing
 * typed it would go as a bare "[Attached: …]", and the AI takes the file for a new upload instead of
 * answering about it). A file just added to the box can still go on its own. Nothing goes while a file
 * is still uploading. */
export function canAsk(input: { text: string; target: AskTarget | null; attachedCount: number; attachmentPending: boolean }): boolean {
  if (input.attachmentPending) return false;
  if (input.text.trim()) return true;
  return !input.target && input.attachedCount > 0;
}

/** What a question about `target` sends: a document goes by its id, anything else by its title in the
 * text, marked the way an attachment is so it never reads as the client's own words. */
export function askAbout(target: AskTarget | null, raw: string): { text: string; documentIds: string[] } {
  const text = raw.trim();
  if (!target) return { text, documentIds: [] };
  if (target.documentId) return { text, documentIds: [target.documentId] };
  if (!text) return { text: "", documentIds: [] };
  // A bracket in the title would end the mark early.
  const title = target.title.replace(/\[/g, "(").replace(/\]/g, ")");
  return { text: `[About: ${title}] ${text}`, documentIds: [] };
}

/** The title a question about an item named in its mark, or null for any other message. */
export const aboutOf = (text: string): string | null => ABOUT_MARK.exec(text)?.[1] ?? null;

/** A question about an item as the client typed it, without the mark `askAbout` put in front. */
export const withoutAbout = (text: string): string => text.replace(ABOUT_MARK, "");

/** Whether the document asked about can't go yet: the API only takes documents that have been read. */
export function unreadTarget(target: AskTarget | null, statusOf: ReadonlyMap<string, DocumentStatus>): "PENDING" | "FAILED" | null {
  const status = target?.documentId ? statusOf.get(target.documentId) : undefined;
  return status === "PENDING" || status === "FAILED" ? status : null;
}

/** The documents a message carries: the one asked about first, then the attached ones. Null when
 * together they go over the cap, so none is dropped without the client knowing. */
export function documentsToSend(asked: readonly string[], attached: readonly string[], max: number): string[] | null {
  const ids = [...new Set([...asked, ...attached])];
  return ids.length > max ? null : ids;
}

const WORD = /[\p{L}\p{N}]/u;

/** Where `title` first stands in `text` as whole words, or -1. Both are lower case. */
function wholeWordsAt(text: string, title: string): number {
  for (let at = text.indexOf(title); at >= 0; at = text.indexOf(title, at + 1)) {
    const before = text[at - 1];
    const after = text[at + title.length];
    if ((!before || !WORD.test(before)) && (!after || !WORD.test(after))) return at;
  }
  return -1;
}

/** The items a message is about, for chips under it: the item a question was asked about, the documents
 * it carries, then each item whose title the text names as whole words, in the order named. A title two
 * items share names neither. */
export function itemChips(message: { text: string; documentIds?: readonly string[] | null }, items: readonly AskTarget[]): AskTarget[] {
  const byDocument = new Map(items.filter((i) => i.documentId).map((i) => [i.documentId!, i]));
  const chips: AskTarget[] = [];
  const seen = new Set<string>();
  const add = (item: AskTarget | undefined) => {
    if (!item || seen.has(item.key)) return;
    seen.add(item.key);
    chips.push(item);
  };
  const titleOf = (item: AskTarget) => item.title.trim().toLowerCase();

  // The asked-about item, whatever its length; askAbout wrote brackets in its title as round ones.
  const about = aboutOf(message.text)?.toLowerCase();
  if (about) {
    const asked = items.filter((item) => titleOf(item).replace(/\[/g, "(").replace(/\]/g, ")") === about);
    if (asked.length === 1) add(asked[0]);
  }
  for (const id of message.documentIds ?? []) add(byDocument.get(id));

  const titleCount = new Map<string, number>();
  for (const item of items) {
    const title = titleOf(item);
    if (title.length >= MIN_TITLE_LENGTH) titleCount.set(title, (titleCount.get(title) ?? 0) + 1);
  }
  const text = withoutAbout(message.text).toLowerCase();
  items
    .map((item) => ({ item, title: titleOf(item) }))
    .filter(({ title }) => titleCount.get(title) === 1)
    .map(({ item, title }) => ({ item, at: wholeWordsAt(text, title) }))
    .filter(({ at }) => at >= 0)
    .sort((a, b) => a.at - b.at)
    .forEach(({ item }) => add(item));
  return chips;
}
