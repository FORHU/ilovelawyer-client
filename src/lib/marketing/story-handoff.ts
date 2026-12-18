import { SEARCH_TEXT_KEY, SEARCH_TEXT_MAX_LENGTH } from "./search-prefill";

/** A string as a script literal that can't close its <script> tag or break the line. */
function literal(value: string) {
  return JSON.stringify(value).replace(/[<\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);
}

/** The page that leaves what a visitor typed on ilovelawyer.com in this site's sessionStorage, then
 * moves on to sign-up. sessionStorage belongs to one origin, so the gateway can't write it for us. */
export function storyHandoffPage(story: string, next: string): string {
  const text = story.trim().slice(0, SEARCH_TEXT_MAX_LENGTH);
  const save = text ? `try{sessionStorage.setItem(${literal(SEARCH_TEXT_KEY)},${literal(text)})}catch(e){}` : "";
  return `<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><title>ilovelawyer</title><script>${save}location.replace(${literal(next)})</script><noscript><a href="${next}">Continue</a></noscript>`;
}
