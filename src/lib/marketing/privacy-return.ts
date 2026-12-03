type PageHistory = {
  currentEntry: { index: number } | null;
  entries(): { index: number; url: string | null }[];
};

/** Return past any contents links to the previous page on this site. */
export function returnFromPrivacy(goHome: () => void) {
  const navigation = (window as Window & { navigation?: PageHistory }).navigation;
  if (navigation?.currentEntry) {
    const current = navigation.currentEntry.index;
    const previous = navigation.entries().slice(0, current).reverse().find(({ url }) =>
      !url || new URL(url).origin !== location.origin || new URL(url).pathname !== location.pathname);
    if (previous?.url && new URL(previous.url).origin === location.origin) {
      window.history.go(previous.index - current);
      return;
    }
  } else if (document.referrer && new URL(document.referrer).origin === location.origin && window.history.length > 1) {
    window.history.back();
    return;
  }
  goHome();
}
