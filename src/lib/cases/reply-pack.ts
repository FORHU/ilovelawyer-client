// The client's reply pack: the items they pick from the case map to answer with (the design's "Add to reply
// pack"), and the words they mean to send. Kept in this browser only, per case; nothing is sent anywhere.

export interface ReplyPack {
  /** Node keys, in the order they were added. */
  ids: string[];
  /** The client's own draft of their reply. */
  draft: string;
}

export const EMPTY_REPLY_PACK: ReplyPack = { ids: [], draft: "" };

export const replyPackKey = (caseId: string) => `ilovelawyer:reply-pack:${caseId}`;

/** A stored pack, read back safely: anything unreadable is an empty pack. */
export function parseReplyPack(raw: string | null): ReplyPack {
  if (!raw) return EMPTY_REPLY_PACK;
  try {
    const value = JSON.parse(raw) as Partial<ReplyPack>;
    const ids = Array.isArray(value.ids) ? [...new Set(value.ids.filter((id): id is string => typeof id === "string"))] : [];
    return { ids, draft: typeof value.draft === "string" ? value.draft : "" };
  } catch {
    return EMPTY_REPLY_PACK;
  }
}

/** The pack with `id` added, or taken out when it's already in. */
export function togglePackItem(pack: ReplyPack, id: string): ReplyPack {
  return pack.ids.includes(id) ? { ...pack, ids: pack.ids.filter((k) => k !== id) } : { ...pack, ids: [...pack.ids, id] };
}

/** Words in a reply that can cost the client their deposit or their case: an admission, an apology, an
 * agreement or a promise to pay. The design's "Check before you send". English only for now. */
const RISKY: { pattern: RegExp; word: string }[] = [
  { pattern: /\bi\s+owe\b|\bowe\s+you\b/i, word: "owe" },
  { pattern: /\bsorry\b/i, word: "sorry" },
  { pattern: /\bapologi[sz]e\b|\bapologies\b/i, word: "apologise" },
  { pattern: /\bmy\s+fault\b/i, word: "my fault" },
  { pattern: /\badmit\b/i, word: "admit" },
  { pattern: /\bi\s+(?:agree|accept)\b|\bagreed\b|\baccepted\b/i, word: "agree" },
  { pattern: /\bi(?:'|’)?ll\s+pay\b|\bi\s+will\s+pay\b/i, word: "I'll pay" },
  { pattern: /\bi\s+caused\b|\bi\s+damaged\b|\bi\s+broke\b/i, word: "I caused" },
];

/** Which risky words a reply uses, in the order RISKY lists them. */
export function riskyWords(text: string): string[] {
  return RISKY.filter((r) => r.pattern.test(text)).map((r) => r.word);
}
