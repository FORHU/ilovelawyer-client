// The two optional questions in the new-case wizard ("what happened", "what you want") are kept
// together in the API's Case.notes, one labelled paragraph each, so the edit form can split them
// again. Anything the client wrote that doesn't follow this shape lands in `happened`.

const HAPPENED = "What happened:";
const WANTS = "What I want:";

export interface IntakeNotes {
  happened: string;
  wants: string;
}

export function composeNotes({ happened, wants }: IntakeNotes): string {
  const parts: string[] = [];
  if (happened.trim()) parts.push(`${HAPPENED} ${happened.trim()}`);
  if (wants.trim()) parts.push(`${WANTS} ${wants.trim()}`);
  return parts.join("\n\n");
}

export function parseNotes(notes: string): IntakeNotes {
  const text = notes.trim();
  if (!text) return { happened: "", wants: "" };
  const at = text.indexOf(WANTS);
  const before = at === -1 ? text : text.slice(0, at);
  const wants = at === -1 ? "" : text.slice(at + WANTS.length);
  return { happened: before.replace(HAPPENED, "").trim(), wants: wants.trim() };
}

/** The notes as the client wrote them, without the labels above: for showing, never for saving. */
export function notesText(notes: string): string {
  const { happened, wants } = parseNotes(notes);
  return [happened, wants].filter(Boolean).join("\n\n");
}

/** Per field, in step with the API's CLIENT_CASE_NOTES_MAX_LENGTH (2000) across both. */
export const NOTES_FIELD_MAX = 900;

/** Keep room for both field labels and the optional outcome in the KR API's 12,000-character notes. */
export const KR_HAPPENED_MAX = 12000 - HAPPENED.length - WANTS.length - 4 - NOTES_FIELD_MAX;

/** A repeat handoff from the same story must not append it again. Existing form edits stay intact. */
export function addStoryToNotes(happened: string, story: string, max = KR_HAPPENED_MAX): string | null {
  if (!story.trim() || happened.trim() === story.trim() || happened.trimEnd().endsWith("\n\n" + story.trim())) return happened;
  const combined = happened.trim() ? `${happened}\n\n${story}` : story;
  return combined.length <= max ? combined : null;
}
