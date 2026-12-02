import fs from "node:fs";
import path from "node:path";
import { describe, it, expect } from "vitest";
import { TENANT_CODES } from "@/lib/tenant/client-tenant";
import { OG_IMAGE, OG_IMAGE_SIZE, ogImageUrl, ogImages } from "../og";

const PUBLIC = path.resolve(import.meta.dirname, "../../../../public");

/** A JPEG's width and height, from its SOF marker. */
function jpegSize(file: string): { width: number; height: number } {
  const bytes = fs.readFileSync(file);
  let i = 2;
  while (i < bytes.length) {
    const marker = bytes[i + 1]!;
    const length = bytes.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xc3) return { height: bytes.readUInt16BE(i + 5), width: bytes.readUInt16BE(i + 7) };
    i += 2 + length;
  }
  throw new Error(`no size in ${file}`);
}

describe("each site's preview image", () => {
  it.each(TENANT_CODES)("%s has its own image, at the size the pages declare", (site) => {
    const file = path.join(PUBLIC, OG_IMAGE[site]);
    expect(fs.existsSync(file), file).toBe(true);
    expect(jpegSize(file)).toEqual(OG_IMAGE_SIZE);
    expect(fs.statSync(file).size).toBeLessThan(300 * 1024);
  });

  it("is different for every site", () => {
    expect(new Set(Object.values(OG_IMAGE)).size).toBe(TENANT_CODES.length);
  });
});

describe("ogImageUrl", () => {
  it("is on the site's canonical origin on a production host, the apex included", () => {
    expect(ogImageUrl("kr-client.ilovelawyer.com", "KR")).toBe("https://kr-client.ilovelawyer.com/og/kr.jpg");
    expect(ogImageUrl("ilovelawyer.com", "UK")).toBe("https://uk-client.ilovelawyer.com/og/uk.jpg");
  });

  it("is on the host that was asked elsewhere, so a preview can be tried there", () => {
    expect(ogImageUrl("ph-client-dev.ilovelawyer.com", "PH")).toBe("https://ph-client-dev.ilovelawyer.com/og/ph.jpg");
    expect(ogImageUrl("uk-client.ilovelawyer.localhost:3004", "UK")).toBe("http://uk-client.ilovelawyer.localhost:3004/og/uk.jpg");
    expect(ogImageUrl("localhost:3004", "UK")).toBe("http://localhost:3004/og/uk.jpg");
  });

  it("falls back to the canonical origin for a missing or malformed host", () => {
    expect(ogImageUrl(null, "UK")).toBe("https://uk-client.ilovelawyer.com/og/uk.jpg");
    expect(ogImageUrl("evil.com/<script>", "KR")).toBe("https://kr-client.ilovelawyer.com/og/kr.jpg");
  });
});

describe("ogImages", () => {
  it("gives Open Graph and X the same image, with its size and alt text", () => {
    expect(ogImages("kr-client.ilovelawyer.com", "KR", "이용약관 | ilovelawyer 대한민국")).toEqual({
      openGraph: [{ url: "https://kr-client.ilovelawyer.com/og/kr.jpg", width: 1200, height: 630, alt: "이용약관 | ilovelawyer 대한민국" }],
      twitter: [{ url: "https://kr-client.ilovelawyer.com/og/kr.jpg", alt: "이용약관 | ilovelawyer 대한민국" }],
    });
  });
});
