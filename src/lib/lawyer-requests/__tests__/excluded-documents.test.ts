import { beforeEach, describe, expect, it, vi } from "vitest";
import { translate, type T } from "@/lib/i18n/translate";
import { useToasts } from "@/lib/toast";
import { KO } from "@/locales/ko";
import {
  EXCLUDED_TOAST_KEY, createExcludedNotice, excludedReason, excludedToNotify, showExcludedDocumentsToast,
  type ExcludedDocument,
} from "../excluded-documents";

// The API's excludedDocuments (FORHU/ilovelawyer-api, client #316), mocked until it ships.
const corrupted: ExcludedDocument = { id: "d1", name: "lease.pdf", reason: "CORRUPTED" };
const unsupported: ExcludedDocument = { id: "d2", name: "voice.amr", reason: "UNSUPPORTED" };
const failed: ExcludedDocument = { id: "d3", name: "scan.jpg", reason: "PROCESSING_FAILED" };
const pending: ExcludedDocument = { id: "d4", name: "contract.docx", reason: "PENDING" };

const en: T = (key, vars) => translate("en", key, vars);
const ko: T = (key, vars) => translate("ko", key, vars);
const toasts = () => useToasts.getState().toasts;

beforeEach(() => useToasts.setState({ toasts: [] }));

describe("excludedToNotify", () => {
  it("lists every unreadable file, and a file still being read only when it's chosen", () => {
    const all = [corrupted, unsupported, failed, pending];
    expect(excludedToNotify(all, [])).toEqual([corrupted, unsupported, failed]);
    expect(excludedToNotify(all, ["d4"])).toEqual(all);
  });

  it("lists every file where all of them are sent (PH)", () => {
    expect(excludedToNotify([corrupted, pending], undefined)).toEqual([corrupted, pending]);
  });

  it("is empty when the API sends no list", () => {
    expect(excludedToNotify(undefined, [])).toEqual([]);
  });
});

describe("the reason for each file", () => {
  it("reads as on the Documents tab for corrupted and unsupported files", () => {
    expect(excludedReason("CORRUPTED")).toBe("This file is corrupted and cannot be processed.");
    expect(excludedReason("UNSUPPORTED")).toBe("This file format is not supported.");
  });

  it("offers a retry for a processing failure and warns about a file still being read", () => {
    expect(excludedReason("PROCESSING_FAILED")).toBe("We couldn't process this file. Try again or upload it again from Documents.");
    expect(excludedReason("PENDING")).toBe("Still being read. It may not be sent.");
  });

  it("has Korean for every reason", () => {
    for (const reason of ["CORRUPTED", "UNSUPPORTED", "PROCESSING_FAILED", "PENDING"] as const) {
      expect(KO[excludedReason(reason)]).toBeTruthy();
    }
  });
});

describe("the toast", () => {
  it("names each file with its reason, stays until dismissed and links to Documents", () => {
    showExcludedDocumentsToast(en, "case 1", [corrupted, unsupported, failed, pending]);
    expect(toasts()).toHaveLength(1);
    const [shown] = toasts();
    expect(shown).toMatchObject({
      tone: "warning",
      key: EXCLUDED_TOAST_KEY,
      durationMs: null,
      title: "Some of your uploaded documents cannot be read and will not be sent to the lawyer.",
      description: "Please upload a supported file format or replace the affected documents if you want the lawyer to review them.",
      link: { href: "/cases/case%201?tab=docs", label: "Go to Documents" },
    });
    expect(shown.items).toEqual([
      { label: "lease.pdf", detail: "This file is corrupted and cannot be processed." },
      { label: "voice.amr", detail: "This file format is not supported." },
      { label: "scan.jpg", detail: "We couldn't process this file. Try again or upload it again from Documents." },
      { label: "contract.docx", detail: "Still being read. It may not be sent." },
    ]);
  });

  it("names every file, however many there are", () => {
    const many = Array.from({ length: 12 }, (_, i) => ({ id: `f${i}`, name: `file-${i}.pdf`, reason: "CORRUPTED" as const }));
    showExcludedDocumentsToast(en, "c", many);
    expect(toasts()[0].items?.map((item) => item.label)).toEqual(many.map((d) => d.name));
  });

  it("is in Korean on KR", () => {
    showExcludedDocumentsToast(ko, "c", [failed]);
    expect(toasts()[0].title).toBe("올리신 서류 중 일부를 읽을 수 없어 변호사에게 전달되지 않습니다.");
    expect(toasts()[0].items?.[0].detail).toBe(KO["We couldn't process this file. Try again or upload it again from Documents."]);
    expect(toasts()[0].link?.label).toBe("서류로 이동");
  });

  it("says files may not be sent, not that they can't be read, when they're all still being read", () => {
    showExcludedDocumentsToast(en, "c", [pending]);
    expect(toasts()[0].title).toBe("Some of your uploaded documents are still being read and may not be sent to the lawyer.");
    showExcludedDocumentsToast(en, "c", [pending, corrupted]);
    expect(toasts()[0].title).toBe("Some of your uploaded documents cannot be read and will not be sent to the lawyer.");
  });

  it("is not shown when no file is affected", () => {
    showExcludedDocumentsToast(en, "c", []);
    expect(toasts()).toEqual([]);
  });

  it("closes the form when the client follows the link", () => {
    const close = vi.fn();
    showExcludedDocumentsToast(en, "c", [corrupted], close);
    toasts()[0].link?.onClick?.();
    expect(close).toHaveBeenCalledOnce();
  });
});

describe("one form's notice", () => {
  it("shows when the form opens, once the list has loaded", () => {
    const notice = createExcludedNotice();
    notice(en, "c", undefined);
    expect(toasts()).toEqual([]);
    notice(en, "c", [corrupted]);
    expect(toasts()).toHaveLength(1);
  });

  it("isn't shown again for the same list, so a dismissed notice stays dismissed", () => {
    const notice = createExcludedNotice();
    notice(en, "c", [corrupted]);
    useToasts.getState().dismiss(toasts()[0].id);
    notice(en, "c", [{ ...corrupted }]);
    expect(toasts()).toEqual([]);
  });

  it("is shown again, in place of the old one, when the list changes", () => {
    const notice = createExcludedNotice();
    notice(en, "c", [corrupted]);
    useToasts.getState().dismiss(toasts()[0].id);
    notice(en, "c", [corrupted, pending]);
    expect(toasts()).toHaveLength(1);
    notice(en, "c", [corrupted, { ...pending, reason: "PROCESSING_FAILED" }]);
    expect(toasts()).toHaveLength(1);
    expect(toasts()[0].items?.[1].detail).toBe("We couldn't process this file. Try again or upload it again from Documents.");
  });

  it("is taken down when nothing is left to name, e.g. a file still being read is unchosen", () => {
    const notice = createExcludedNotice();
    notice(en, "c", [pending]);
    notice(en, "c", []);
    expect(toasts()).toEqual([]);
  });

  it("is shown again in the new language when the client switches", () => {
    const notice = createExcludedNotice();
    notice(en, "c", [corrupted]);
    notice(ko, "c", [corrupted]);
    expect(toasts()).toHaveLength(1);
    expect(toasts()[0].items?.[0].detail).toBe("이 파일은 손상되어 처리할 수 없습니다.");
  });

  it("is taken down when the form closes, and shown afresh when it opens again", () => {
    const notice = createExcludedNotice();
    notice(en, "c", [corrupted]);
    notice.close();
    expect(toasts()).toEqual([]);
    notice(en, "c", [corrupted]);
    expect(toasts()).toHaveLength(1);
  });

  it("replaces a notice another form left up, so it's never shown twice", () => {
    createExcludedNotice()(en, "a", [corrupted]);
    createExcludedNotice()(en, "b", [unsupported]);
    expect(toasts().map((toast) => toast.items?.[0].label)).toEqual(["voice.amr"]);
  });

  it("leaves other toasts alone", () => {
    useToasts.setState({ toasts: [{ id: 999, title: "Request sent" }] });
    const notice = createExcludedNotice();
    notice(en, "c", [corrupted]);
    notice(en, "c", []);
    expect(toasts()).toEqual([{ id: 999, title: "Request sent" }]);
  });
});
