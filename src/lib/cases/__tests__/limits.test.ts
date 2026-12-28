import { describe, expect, it } from "vitest";
import { DOCUMENT_ACCEPT } from "@/components/ui/file-picker";
import { setCurrentLang } from "@/lib/i18n/translate";
import { refusedMessage, checkFiles, describeLimits, offeredExtensions, type UploadLimits } from "../limits";

const file = (name: string, size = 10) => new File([new Uint8Array(size)], name);
const api = (extensions: string[]): UploadLimits => ({ upload: { extensions } });

describe("upload file types", () => {
  it.each(["heic", "webp", "m4a", "wav"])("offers .%s in the picker", (ext) => {
    expect(DOCUMENT_ACCEPT.split(",")).toContain(`.${ext}`);
  });

  it("accepts photos and voice memos the API accepts, by picker or drop", () => {
    const limits = api(["pdf", "jpg", "png", "webp", "heic", "mp3", "mp4", "m4a", "wav"]);
    const names = ["phone-photo.heic", "screenshot.webp", "voice-memo.m4a", "recording.wav", "IMG_1.HEIC"];
    const { accepted, rejected } = checkFiles(names.map((n) => file(n)), limits);
    expect(accepted.map((f) => f.name)).toEqual(names);
    expect(rejected).toEqual([]);
  });

  it("refuses an unsupported file and lists the supported formats", () => {
    const { accepted, rejected } = checkFiles([file("setup.exe")], api(["pdf", "png", "heic"]));
    expect(accepted).toEqual([]);
    expect(rejected).toEqual(["setup.exe isn't a type we can read. We accept PDF, PNG or HEIC."]);
  });

  it.each(["overtime_calc_macro.xlsm", "addin.XLAM"])("turns away macro-enabled Excel (%s), even if the API still lists it, or has not answered yet", (name) => {
    for (const limits of [api(["pdf", "xlsx", "xlsm", "xlam"]), undefined]) {
      const { accepted, rejected } = checkFiles([file(name)], limits);
      expect(accepted).toEqual([]);
      expect(rejected).toHaveLength(1);
    }
    expect(checkFiles([file("pay.xlsx")], api(["xlsx", "xlsm"])).accepted).toHaveLength(1);
  });

  it("never offers a type the API no longer takes", () => {
    expect(offeredExtensions(api(["pdf"]))).toEqual(["pdf"]);
    expect(checkFiles([file("a.heic")], api(["pdf"])).rejected).toHaveLength(1);
  });

  it("names the types in the limits line, with no size", () => {
    expect(describeLimits(api(["webp", "heic", "m4a", "wav"]))).toBe("WEBP, HEIC, M4A or WAV");
  });

  it("has no size limit: a huge file, or many, all go through", () => {
    const big = file("hearing.mp4");
    Object.defineProperty(big, "size", { value: 40 * 1024 ** 3 });
    const many = Array.from({ length: 300 }, (_, i) => file(`p${i}.pdf`));
    const { accepted, rejected } = checkFiles([big, ...many], api(["pdf", "mp4"]));
    expect(accepted).toHaveLength(301);
    expect(rejected).toEqual([]);
  });

  it("ignores a maxBytes an older API still sends", () => {
    const big = file("a.pdf");
    Object.defineProperty(big, "size", { value: 5 * 1024 ** 3 });
    expect(checkFiles([big], { upload: { extensions: ["pdf"], maxBytes: 1024 ** 3 } }).accepted).toEqual([big]);
  });
});

it("words a refused file in the language of the moment it's shown", () => {
  const limits: UploadLimits = { upload: { extensions: ["pdf"] } };
  const { refused } = checkFiles([new File(["x"], "a.zip")], limits);
  expect(refused).toEqual(["a.zip"]);
  setCurrentLang("ko");
  const korean = refusedMessage(refused[0], limits);
  setCurrentLang("en");
  expect(korean).toContain("a.zip은(는)");
  expect(refusedMessage(refused[0], limits)).toBe("a.zip isn't a type we can read. We accept PDF.");
});
