/** Interview replies support HTTP(S) citations and balanced inline bold. */
const INLINE_MARKUP = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|\*\*(?=\S)(.+?)(?<=\S)\*\*/g;

export type CitationSegment = { kind: "text"; text: string } | { kind: "strong"; text: string } | { kind: "link"; label: string; href: string };

export function citationSegments(text: string): CitationSegment[] {
  const segments: CitationSegment[] = [];
  let last = 0;
  for (const match of text.matchAll(INLINE_MARKUP)) {
    if (match.index > last) segments.push({ kind: "text", text: text.slice(last, match.index) });
    const [, label, href, bold] = match;
    segments.push(href ? { kind: "link", label, href } : { kind: "strong", text: bold });
    last = match.index + match[0].length;
  }
  if (last < text.length) segments.push({ kind: "text", text: text.slice(last) });
  return segments;
}
