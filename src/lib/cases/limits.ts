import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api/fetch";
import { useSession } from "@/lib/auth/session";
import { DOCUMENT_ACCEPT } from "@/components/ui/file-picker";
import { tr } from "@/lib/i18n/translate";

/** What the API accepts in an upload (GET /api/client/limits): file types only. There's no size
 * limit (decided 2026-12-07); `maxBytes` came from older API versions and is ignored. */
export interface UploadLimits {
  upload: { extensions: string[]; maxBytes?: number };
}

export function getLimits() {
  return apiFetch<UploadLimits>("/api/client/limits");
}

export function useLimitsQuery() {
  const userId = useSession((s) => s.user?.id);
  return useQuery({ queryKey: ["limits", userId ?? "signed-out"], queryFn: getLimits, enabled: !!userId, staleTime: 1000 * 60 * 60 });
}

const extensionOf = (name: string) => name.split(".").pop()?.toLowerCase() ?? "";

/** The types this app offers, as the API accepts them: ["pdf", "docx", …]. */
export function offeredExtensions(limits?: UploadLimits) {
  const offered = DOCUMENT_ACCEPT.split(",").map((e) => e.replace(".", ""));
  return limits ? offered.filter((e) => limits.upload.extensions.includes(e)) : offered;
}

/** "PDF, DOC or PNG" */
function listTypes(types: string[]) {
  const upper = types.map((e) => e.toUpperCase());
  return upper.length > 1 ? tr("{list} or {last}", { list: upper.slice(0, -1).join(", "), last: upper.at(-1)! }) : upper.join("");
}

/** "PDF, DOC, DOCX, XLSX, TXT, JPG, JPEG or PNG" — no size, since there's no size limit. */
export function describeLimits(limits?: UploadLimits) {
  return listTypes(offeredExtensions(limits));
}

/** Why a file was turned away, in the page's language. */
export function refusedMessage(name: string, limits?: UploadLimits) {
  return tr("{name} isn't a type we can read. We accept {types}.", { name, types: listTypes(offeredExtensions(limits)) });
}

/** Splits picked or dropped files into those the API will take and reasons for those it won't, so a
 * dropped file the file dialog would have filtered out is turned away before it uploads. Type only:
 * there's no size limit. A message that stays on screen is made from `refused` (the names) with
 * refusedMessage as it's shown, so it follows the language when that is switched. */
export function checkFiles(files: File[], limits?: UploadLimits) {
  const types = offeredExtensions(limits);
  const accepted: File[] = [];
  const refused: string[] = [];
  for (const file of files) {
    if (!types.includes(extensionOf(file.name))) {
      refused.push(file.name);
    } else {
      accepted.push(file);
    }
  }
  return { accepted, refused, rejected: refused.map((name) => refusedMessage(name, limits)) };
}
