import { describe, expect, it } from "vitest";
import { privacyFor, type PrivacyNotice } from "../privacy";

// Check the strings used by both /privacy and its metadata. Report the offending text in CI.
function fieldsWithBrackets(notice: PrivacyNotice): string[] {
  const fields = [notice.title, notice.description, notice.updated];
  for (const section of notice.sections) {
    fields.push(section.title, ...section.blocks.flat());
    if (section.table) fields.push(...section.table.headings, ...section.table.rows.flat());
  }
  return fields.filter((field) => field.includes("[") || field.includes("]"));
}

describe.each(["UK", "PH"] as const)("%s privacy notice", (site) => {
  for (const lang of ["en", "ko"] as const) {
    const notice = privacyFor(site, lang);
    it(
      `has no placeholders in the ${lang} page or metadata`,
      () => expect(fieldsWithBrackets(notice)).toEqual([]),
    );
  }
});

it.each(["[ICO NUMBER]", "[DPO: to be appointed]", "[", "]"])(
  "reports %s in every rendered privacy field",
  (marker) => {
    const values = ["title", "description", "updated", "heading", "paragraph", "list item", "column", "name", "purpose"]
      .map((label) => `${label} ${marker}`);
    const [title, description, updated, heading, paragraph, item, column, name, purpose] = values;
    const notice: PrivacyNotice = {
      title, description, updated, version: "published",
      sections: [{ title: heading, blocks: [paragraph, [item]], table: {
        headings: [column, "Purpose"], rows: [[name, purpose]],
      } }],
    };
    expect(fieldsWithBrackets(notice)).toEqual(values);
  },
);
