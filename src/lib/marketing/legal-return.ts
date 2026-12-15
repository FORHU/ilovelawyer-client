type PageHistory = {
  currentEntry: { index: number } | null;
  entries(): { index: number; url: string | null }[];
};

/** The Terms, Privacy and Refunds pages (LegalPage). Their footers link to each other, so "Go back"
 * skips them all: Terms → Privacy → Back returns to the page before Terms, not to Terms. */
const LEGAL_PATHS: ReadonlySet<string> = new Set(["/terms", "/privacy", "/refunds"]);

const isLegalPath = (pathname: string) => LEGAL_PATHS.has(pathname);

let previousPage: string | undefined;

/** Kept in tab memory for browsers without the Navigation API. A new document starts empty. */
export function rememberPageForLegal() {
  if (!isLegalPath(location.pathname)) previousPage = location.href;
}

/** Return past any contents links and other legal pages to the previous page on this site; home
 * (`/`) when there is none. */
export function returnFromLegal(replace: (href: string) => void) {
  const navigation = (window as Window & { navigation?: PageHistory }).navigation;
  if (navigation?.currentEntry) {
    const current = navigation.currentEntry.index;
    const previous = navigation.entries().slice(0, current).reverse().find(({ url }) =>
      !url || new URL(url).origin !== location.origin || !isLegalPath(new URL(url).pathname));
    if (previous?.url && new URL(previous.url).origin === location.origin) {
      window.history.go(previous.index - current);
      return;
    }
  } else {
    const source = previousPage || document.referrer;
    if (source && window.history.length > 1) {
      const url = new URL(source);
      if (url.origin === location.origin && !isLegalPath(url.pathname)) {
        replace(url.pathname + url.search + url.hash);
        return;
      }
    }
  }
  replace("/");
}
