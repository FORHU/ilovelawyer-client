import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LongText, LongTextView } from "../long-text";

const text = "My team lead said they would pay everything together the following month.\nThe CEO would not pick up.";
const view = (expanded: boolean, overflows: boolean) =>
  renderToStaticMarkup(createElement(LongTextView, { text, expanded, overflows, onToggle: () => {} }));

describe("Long case details: Show more instead of a scroll box (#409)", () => {
  it("shows the first four lines and a Show more toggle when the text runs longer", () => {
    const html = view(false, true);
    expect(html).toContain("line-clamp-4");
    expect(html).toContain(">Show more</button>");
    expect(html).toContain('aria-expanded="false"');
  });

  it("opens the whole text in place, with Show less to fold it again", () => {
    const html = view(true, true);
    expect(html).not.toContain("line-clamp-4");
    expect(html).toContain(">Show less</button>");
    expect(html).toContain('aria-expanded="true"');
  });

  it("has no toggle when the text fits", () => {
    expect(view(false, false)).not.toContain("<button");
  });

  it("points the toggle at the text it opens", () => {
    const html = view(false, true);
    const id = /<p id="([^"]+)"/.exec(html)?.[1];
    expect(id).toBeTruthy();
    expect(html).toContain(`aria-controls="${id}"`);
  });

  it("never puts the text in a box with its own scrollbar", () => {
    const html = renderToStaticMarkup(createElement(LongText, { text }));
    expect(html).not.toMatch(/overflow-y-auto|max-h-/);
    expect(html).toContain("The CEO would not pick up.");
  });
});
