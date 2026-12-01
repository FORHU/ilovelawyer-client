import { describe, expect, it } from "vitest";
import { privacyFor, type PrivacyNotice } from "../privacy";

// Check the strings used by both /privacy and its metadata. Report the offending text in CI.
function fieldsWithBrackets(notice: PrivacyNotice): string[] {
  const fields = [notice.title, notice.description, notice.updated];
  for (const section of notice.sections) {
    fields.push(section.title, ...section.blocks.flat());
  }
  return fields.filter((field) => field.includes("[") || field.includes("]"));
}

describe.each(["UK", "PH"] as const)("%s privacy notice", (site) => {
  for (const lang of ["en", "ko"] as const) {
    const notice = privacyFor(site, lang);
    // The existing UK draft is held for sign-off. All other rendered text, including
    // PH's preparing page, runs through the check even before the final notice is released.
    it.skipIf(site === "UK" && notice.version === "uk-draft")(
      `has no placeholders in the ${lang} page or metadata`,
      () => expect(fieldsWithBrackets(notice)).toEqual([]),
    );
  }
});

it.each(["[ICO NUMBER]", "[DPO: to be appointed]", "[", "]"])(
  "reports %s in every rendered privacy field",
  (marker) => {
    const values = ["title", "description", "updated", "heading", "paragraph", "list item"]
      .map((label) => `${label} ${marker}`);
    const [title, description, updated, heading, paragraph, item] = values;
    const notice = {
      title, description, updated, version: "published",
      sections: [{ title: heading, blocks: [paragraph, [item]] }],
    };
    expect(fieldsWithBrackets(notice)).toEqual(values);
  },
);
