import { describe, expect, it } from "vitest";
import type { ConsentState } from "@/lib/consent/consents";
import { krEvidenceAiAllowed } from "@/lib/consent/kr-ai";

const notice = { version: "v2", en: "Current notice", ko: "현재 고지" };
const purposes = ["AI_PROCESSING", "SENSITIVE_INFO", "OVERSEAS_TRANSFER_AI"];
const grants: ConsentState[] = purposes.map(purpose => ({ purpose, status: "granted", outdated: false, version: "v2" }));

describe("KR evidence note generation and dictation", () => {
  it("requires the currently published notice and consent records", () => {
    expect(krEvidenceAiAllowed(grants, notice)).toBe(true);
    expect(krEvidenceAiAllowed(grants, null)).toBe(false);
    expect(krEvidenceAiAllowed(undefined, notice)).toBe(false);
    expect(krEvidenceAiAllowed(grants, { ...notice, version: "v3" })).toBe(false);
  });

  it.each(purposes)("falls back to typing for a missing, withdrawn or outdated %s grant", purpose => {
    const remaining = grants.filter(grant => grant.purpose !== purpose);
    expect(krEvidenceAiAllowed(remaining, notice)).toBe(false);
    expect(krEvidenceAiAllowed([...remaining, { purpose, status: "withdrawn", outdated: false, version: "v2" }], notice)).toBe(false);
    expect(krEvidenceAiAllowed([...remaining, { purpose, status: "granted", outdated: true, version: "v2" }], notice)).toBe(false);
  });
});
