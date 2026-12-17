import { describe, it, expect } from "vitest";
import { collapseSameEntities, isSameEntity, normaliseEntityName } from "../entity-names";
import type { IntakePerson, IntakeSource } from "@/lib/types";

const chat: IntakeSource = { kind: "CLIENT", messageId: "m1", documentId: null, documentName: null, page: null };
const contract: IntakeSource = { kind: "DOCUMENT", messageId: null, documentId: "d1", documentName: "contract.pdf", page: 1 };
const person = (name: string, role: string, sources: IntakeSource[], kind?: IntakePerson["kind"]): IntakePerson => ({ id: name, text: name, name, role, sources, kind });

describe("normaliseEntityName", () => {
  it.each([
    "Hanbit Logistics Co., Ltd.",
    "Hanbit Logistics Ltd",
    "Hanbit Logistics Limited",
    "HANBIT LOGISTICS INC.",
    "Hanbit Logistics Corp.",
    "주식회사 Hanbit Logistics",
    "(주)Hanbit Logistics",
    "㈜ Hanbit Logistics",
    "Hanbit  Logistics",
  ])("reduces %s to the bare name", (name) => {
    expect(normaliseEntityName(name)).toBe("hanbit logistics");
  });

  it("reduces Korean company names the same way", () => {
    expect(normaliseEntityName("주식회사 한빛물류")).toBe(normaliseEntityName("(주)한빛물류"));
    expect(normaliseEntityName("한빛물류 유한회사")).toBe("한빛물류");
  });

  it("keeps a name that is only a legal form", () => {
    expect(normaliseEntityName("Limited")).toBe("limited");
  });
});

describe("collapseSameEntities", () => {
  it("merges the chat and contract spellings into one entry with both sources", () => {
    const out = collapseSameEntities([
      person("Hanbit Logistics", "employer", [chat], "opponent"),
      person("Hanbit Logistics Co., Ltd.", "employer named in the employment contract", [contract], "opponent"),
    ]);
    expect(out).toHaveLength(1);
    expect(out[0].name).toBe("Hanbit Logistics Co., Ltd.");
    expect(out[0].role).toBe("employer named in the employment contract");
    expect(out[0].sources).toEqual([chat, contract]);
  });

  it("joins roles that don't contain each other", () => {
    const out = collapseSameEntities([person("Acme Ltd", "employer", [chat]), person("Acme", "landlord", [contract])]);
    expect(out[0].role).toBe("employer; landlord");
  });

  it("keeps different entities apart", () => {
    const out = collapseSameEntities([
      person("Hanbit Logistics", "employer", [chat]),
      person("Hanbit Logistics Busan Branch", "workplace", [chat]),
      person("Han Tae-sik", "CEO", [chat]),
    ]);
    expect(out).toHaveLength(3);
  });

  it("never merges a client with an opponent", () => {
    expect(isSameEntity(person("Kim", "me", [chat], "client"), person("Kim", "other side", [chat], "opponent"))).toBe(false);
    expect(collapseSameEntities([person("Kim", "me", [chat], "client"), person("Kim", "other side", [chat], "opponent")])).toHaveLength(2);
  });

  it("does not change its input", () => {
    const a = person("Acme", "employer", [chat]);
    collapseSameEntities([a, person("Acme Ltd", "employer", [contract])]);
    expect(a.sources).toHaveLength(1);
    expect(a.name).toBe("Acme");
  });
});
