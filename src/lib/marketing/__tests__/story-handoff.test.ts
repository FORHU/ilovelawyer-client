import { describe, expect, it } from "vitest";
import { GET, POST } from "@/app/handoff/story/route";
import { storyHandoffPage } from "../story-handoff";

/** Runs the page's script against a stand-in tab, and says what it stored and where it went. */
function run(html: string) {
  const stored = new Map<string, string>();
  let went = "";
  const script = html.slice(html.indexOf("<script>") + 8, html.indexOf("</script>"));
  new Function("sessionStorage", "location", script)(
    { setItem: (k: string, v: string) => stored.set(k, v) },
    { replace: (to: string) => (went = to) },
  );
  return { story: stored.get("ilovelawyer.search-prefill"), went };
}

describe("storyHandoffPage", () => {
  it("keeps the story for after sign-up and moves on", () => {
    expect(run(storyHandoffPage("  My landlord kept my deposit ", "/signup"))).toEqual({ story: "My landlord kept my deposit", went: "/signup" });
  });

  it("can't be broken out of by what was typed", () => {
    const nasty = `</script><script>alert(1)</script> "quoted" \\ line\nbreak\u2028end`;
    const html = storyHandoffPage(nasty, "/signup");
    expect(html.match(/<\/script>/g)).toHaveLength(1);
    expect(run(html).story).toBe(nasty);
  });

  it("stores nothing for an empty box", () => {
    expect(run(storyHandoffPage("   ", "/signup"))).toEqual({ story: undefined, went: "/signup" });
  });

  it("keeps no more than the sign-up flow holds", () => {
    expect(run(storyHandoffPage("a".repeat(5000), "/signup")).story).toHaveLength(2000);
  });
});

describe("/handoff/story", () => {
  const post = (site?: string) =>
    POST(
      new Request("http://ph-client.ilovelawyer.localhost:3004/handoff/story", {
        method: "POST",
        headers: site ? { "sec-fetch-site": site } : undefined,
        body: new URLSearchParams({ story: "I was let go" }),
      }),
    );

  it("answers ilovelawyer.com's post with a page that isn't cached", async () => {
    const res = await post("same-site");
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.text()).toContain("I was let go");
  });

  it("refuses another website's post", async () => {
    expect((await post("cross-site")).status).toBe(403);
  });

  it("sends a plain visit to the root of the same client site", () => {
    const res = GET();
    expect(res.status).toBe(307);
    // A relative Location stays on whichever site was opened (PH, KR or UK), whatever host a proxy reports.
    expect(res.headers.get("location")).toBe("/");
    for (const host of ["ph-client.ilovelawyer.com", "kr-client.ilovelawyer.com", "uk-client.ilovelawyer.com"]) {
      expect(new URL(res.headers.get("location")!, `https://${host}/handoff/story`).href).toBe(`https://${host}/`);
    }
  });

  it("keeps a visit's redirect out of caches", () => {
    expect(GET().headers.get("cache-control")).toBe("no-store");
  });
});
