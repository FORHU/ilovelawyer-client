import { useEffect, useRef } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useLanguage } from "@/components/site/language-provider";

/** The case queries (caseKeys) the API answers in the app's language: the Overview, and a title the AI
 * suggested. */
const IN_APP_LANGUAGE = new Set<unknown>(["list", "archived", "detail", "intake"]);

/** After a language switch: asks for those again. An answer still on its way is in the old language, so
 * it's dropped first. */
export async function refetchInAppLanguage(queryClient: QueryClient) {
  const filters = { predicate: ({ queryKey }: { queryKey: readonly unknown[] }) => queryKey[0] === "cases" && IN_APP_LANGUAGE.has(queryKey[2]) };
  await queryClient.cancelQueries(filters);
  await queryClient.invalidateQueries(filters);
}

/** Follows the language switch (KR). The page keeps what it shows until the new text arrives. */
export function useRefetchOnLanguageSwitch() {
  const queryClient = useQueryClient();
  const { lang } = useLanguage();
  const shown = useRef(lang);
  useEffect(() => {
    if (shown.current === lang) return;
    shown.current = lang;
    void refetchInAppLanguage(queryClient);
  }, [lang, queryClient]);
}
