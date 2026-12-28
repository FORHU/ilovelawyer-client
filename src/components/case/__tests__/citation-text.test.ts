import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CitationText } from "../citation-text";

const render = (text: string) => renderToStaticMarkup(createElement(CitationText, { text }));

describe("Interview reply formatting", () => {
  it("renders names and amounts in bold alongside clickable citations", () => {
    const html = render("**River Ltd** kept **£385**.\nSee [Receipt](https://example.org/receipt).");
    expect(html).toContain("<strong>River Ltd</strong> kept <strong>£385</strong>.\nSee ");
    expect(html).toContain('href="https://example.org/receipt"');
  });

  it("keeps a citation clickable when the writer emphasizes the link or its label", () => {
    expect(render("**[영수증](https://example.org/r)**")).toMatch(/<strong><a .*영수증.*<\/a><\/strong>/u);
    expect(render("[**Resibo**](https://example.org/r)")).toContain("<strong>Resibo</strong>");
  });

  it("leaves unfinished markup readable and treats user-provided HTML as text", () => {
    expect(render("See **unfinished")).toBe("See **unfinished");
    expect(render("**<em>detail</em>**")).toBe("<strong>&lt;em&gt;detail&lt;/em&gt;</strong>");
  });
});
