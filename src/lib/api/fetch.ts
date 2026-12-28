import { hasSessionCookie } from "@/lib/auth/session-hint";
import { useSession } from "@/lib/auth/session";
import { API_URL, COOKIE_PATHS } from "./config";
import { msg } from "@/lib/i18n/msg";
import { currentLang, tr } from "@/lib/i18n/translate";

/** A failed API call. `status` is 0 when the API couldn't be reached at all. `code` is the API's
 * optional machine-readable reason (e.g. WRONG_APP), absent on most errors. `body` carries any
 * extra data an error code sends along, e.g. GOOGLE_LINK_REQUIRED's `email`. `key` is the message's
 * translation key when it is the app's own rather than the API's (see errorKey). */
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
    public body?: Record<string, unknown>,
    public key?: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** What to keep for an error that stays on screen: show it with t(), so it follows the language when
 * that is switched. The app's own messages and `fallback` are translation keys; the API's text isn't
 * in the catalog, so t() leaves it as it came. */
export function errorKey(err: unknown, fallback: string): string {
  if (err instanceof ApiError && err.key) return err.key;
  return err instanceof Error && err.message ? err.message : fallback;
}

/** An error in the app's own words: `key` is English, translated for `message`. */
const ownError = (key: string, status: number, code?: string, body?: Record<string, unknown>) => new ApiError(tr(key), status, code, body, key);

const COOKIE_PATH_SET = new Set<string>(COOKIE_PATHS);

// Cookie paths go same-origin through next.config.ts's rewrite; everything else straight to the API.
function resolveUrl(path: string): string {
  return COOKIE_PATH_SET.has(path) ? path : `${API_URL}${path}`;
}

function buildHeaders(extra?: HeadersInit): Record<string, string> {
  const { accessToken } = useSession.getState();
  return {
    "Content-Type": "application/json",
    // Tells the API this is the client app: a new account is created as a USER, and a lawyer
    // account is refused here (409 WRONG_APP). Without it the API treats the call as the lawyer
    // app, so every request must carry it.
    "X-Client-App": "user",
    // The language the client has chosen in the app. The API writes what the AI produces for the case
    // (title, story so far, timeline) in it, rather than in whatever language the documents are in.
    "X-App-Language": currentLang(),
    ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    ...(extra as Record<string, string> | undefined),
  };
}

/** Non-httpOnly companion of the refresh cookie (a bare "1" flag). Lets a page skip a refresh
 * that's bound to fail when no session cookie can exist, e.g. a first visit to /login. */
export function hasSessionHint(): boolean {
  return typeof document !== "undefined" && hasSessionCookie(document.cookie);
}

let refreshPromise: Promise<string> | null = null;

async function redeemRefreshCookie(): Promise<string> {
  const res = await fetch(resolveUrl("/api/auth/refresh"), {
    method: "POST",
    credentials: "include",
    headers: buildHeaders(),
  });
  if (!res.ok) throw new ApiError("Your session has ended. Sign in again.", res.status);
  const { accessToken } = (await res.json()) as { accessToken: string };
  useSession.getState().setAccessToken(accessToken);
  return accessToken;
}

/** The refresh token is single-use: the API rotates it on every refresh. Concurrent callers share
 * one in-flight request, and a Web Lock serializes tabs, so a second redemption never sends a
 * cookie the first one already spent. */
export function refreshAccessToken(): Promise<string> {
  if (refreshPromise) return refreshPromise;
  const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
  const redeemed = locks
    ? (locks.request("ilovelawyer-client-auth-refresh", redeemRefreshCookie) as unknown as Promise<string>)
    : redeemRefreshCookie();
  refreshPromise = redeemed.finally(() => {
    refreshPromise = null;
  });
  return refreshPromise;
}

type FetchOptions = Omit<RequestInit, "credentials"> & {
  /** For the auth calls themselves: a 401 there is an answer, not an expired access token. */
  skipAuthRefresh?: boolean;
};

async function send(path: string, options: FetchOptions): Promise<Response> {
  const { skipAuthRefresh, headers, ...init } = options;
  void skipAuthRefresh; // apiFetch's own option, not a fetch() one
  try {
    const built = buildHeaders(headers);
    // A multipart body (a recording) needs the browser's own Content-Type, with its boundary.
    if (init.body instanceof FormData) delete built["Content-Type"];
    return await fetch(resolveUrl(path), { ...init, credentials: "include", headers: built });
  } catch {
    throw ownError(msg("Couldn't reach ilovelawyer. Check your connection and try again."), 0);
  }
}

async function throwIfNotOk(res: Response): Promise<void> {
  if (res.ok) return;
  const body = (await res.json().catch(() => ({}))) as { message?: string; code?: string } & Record<string, unknown>;
  if (res.status < 500 && body.message) throw new ApiError(body.message, res.status, body.code, body);
  throw ownError(res.status >= 500 ? msg("Something went wrong on our side. Try again in a moment.") : msg("Request failed"), res.status, body.code, body);
}

/** The filename from a Content-Disposition header, preferring the exact UTF-8 `filename*`. */
function filenameFrom(disposition: string | null): string | null {
  if (!disposition) return null;
  const star = /filename\*=UTF-8''([^;]+)/i.exec(disposition);
  if (star) {
    try {
      return decodeURIComponent(star[1]);
    } catch {
      // fall through to the plain filename
    }
  }
  return /filename="?([^";]+)"?/i.exec(disposition)?.[1] ?? null;
}

/** A file from the API (a download route), with the same auth refresh as apiFetch. Errors come
 * back as ApiError, read from the JSON error body. `options` makes it a POST when the request
 * carries a body (an export that takes the password). */
export async function apiFetchBlob(path: string, options: FetchOptions = {}): Promise<{ blob: Blob; filename: string | null }> {
  let res = await send(path, options);
  if (res.status === 401) {
    try {
      await refreshAccessToken();
    } catch (err) {
      useSession.getState().clear();
      throw err;
    }
    res = await send(path, options);
  }
  await throwIfNotOk(res);
  return { blob: await res.blob(), filename: filenameFrom(res.headers.get("Content-Disposition")) };
}

export async function apiFetch<T>(path: string, options: FetchOptions = {}): Promise<T> {
  let res = await send(path, options);

  if (res.status === 401 && !options.skipAuthRefresh) {
    try {
      await refreshAccessToken();
    } catch (err) {
      useSession.getState().clear();
      throw err;
    }
    res = await send(path, options);
  }

  await throwIfNotOk(res);
  // 204s have no body; res.json() would throw on the empty string.
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}
