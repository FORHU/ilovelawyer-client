type PageHistory = {
  currentEntry: { index: number } | null;
  entries(): { index: number; url: string | null }[];
};

let previousPage: string | undefined;

/** Kept in tab memory for browsers without the Navigation API. A new document starts empty. */
export function rememberPageForPrivacy() {
  if (location.pathname !== "/privacy") previousPage = location.href;
}

/** Return past any contents links to the previous page on this site. */
export function returnFromPrivacy(replace: (href: string) => void) {
  const navigation = (window as Window & { navigation?: PageHistory }).navigation;
  if (navigation?.currentEntry) {
    const current = navigation.currentEntry.index;
    const previous = navigation.entries().slice(0, current).reverse().find(({ url }) =>
      !url || new URL(url).origin !== location.origin || new URL(url).pathname !== location.pathname);
    if (previous?.url && new URL(previous.url).origin === location.origin) {
      window.history.go(previous.index - current);
      return;
    }
  } else {
    const source = previousPage || document.referrer;
    if (source && window.history.length > 1) {
      const url = new URL(source);
      if (url.origin === location.origin && url.pathname !== location.pathname) {
        replace(url.pathname + url.search + url.hash);
        return;
      }
    }
  }
  replace("/");
}
