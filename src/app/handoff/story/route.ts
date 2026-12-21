import { storyHandoffPage } from "@/lib/marketing/story-handoff";

/** Someone who opens this address themselves (it only ever receives a post) goes to the home page of
 * the site they're on. The Location is relative, so it stays on that host: PH, KR or UK, and
 * whatever host a proxy in front reports. */
export function GET() {
  return new Response(null, { status: 307, headers: { Location: "/", "Cache-Control": "no-store" } });
}

/** Where ilovelawyer.com (ilovelawyer-web) sends a story typed there (a 307, so the browser posts it
 * here itself).
 * It goes on to sign-up; the story stays in the request body, never a URL. */
export async function POST(request: Request) {
  // Only our own sites may put text into a visitor's new case.
  if (request.headers.get("sec-fetch-site") === "cross-site") return new Response(null, { status: 403 });
  const story = (await request.formData().catch(() => null))?.get("story");
  return new Response(storyHandoffPage(typeof story === "string" ? story : "", "/signup"), {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  });
}
