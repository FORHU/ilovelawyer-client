/** Map items in the Graph tab's chat: what a question about one sends, and which items a message names. */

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

/** What a question about `target` sends: a document goes by its id, anything else by its title in the
 * text, marked the way an attachment is so it never reads as the client's own words. */
export function askAbout(target: AskTarget | null, raw: string): { text: string; documentIds: string[] } {
  const text = raw.trim();
  if (!target) return { text, documentIds: [] };
  if (target.documentId) return { text, documentIds: [target.documentId] };
  if (!text) return { text: "", documentIds: [] };
  return { text: `[About: ${target.title}] ${text}`, documentIds: [] };
}

/** The items a message is about, for chips under it: the documents it carries, then each item whose
 * title the text names, in the order named. A title two items share names neither. */
export function itemChips(message: { text: string; documentIds?: readonly string[] | null }, items: readonly AskTarget[]): AskTarget[] {
  const byDocument = new Map(items.filter((i) => i.documentId).map((i) => [i.documentId!, i]));
  const chips: AskTarget[] = [];
  const seen = new Set<string>();
  const add = (item: AskTarget | undefined) => {
    if (!item || seen.has(item.key)) return;
    seen.add(item.key);
    chips.push(item);
  };
  for (const id of message.documentIds ?? []) add(byDocument.get(id));

  const titleCount = new Map<string, number>();
  for (const item of items) {
    const title = item.title.trim().toLowerCase();
    if (title.length >= MIN_TITLE_LENGTH) titleCount.set(title, (titleCount.get(title) ?? 0) + 1);
  }
  const text = message.text.toLowerCase();
  items
    .map((item) => ({ item, title: item.title.trim().toLowerCase() }))
    .filter(({ title }) => titleCount.get(title) === 1)
    .map(({ item, title }) => ({ item, at: text.indexOf(title) }))
    .filter(({ at }) => at >= 0)
    .sort((a, b) => a.at - b.at)
    .forEach(({ item }) => add(item));
  return chips;
}

/** A question about an item as the client typed it, without the mark `askAbout` put in front. */
export const withoutAbout = (text: string): string => text.replace(/^\[About: [^\]]*\] /, "");
