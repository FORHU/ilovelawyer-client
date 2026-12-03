"use client";

import { Suspense, useEffect } from "react";
import { usePathname } from "next/navigation";
import { rememberPageForPrivacy } from "@/lib/marketing/privacy-return";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { ApiError } from "@/lib/api/fetch";
import { SiteProvider } from "@/components/site/site-provider";
import { LanguageProvider } from "@/components/site/language-provider";
import { useSiteTheme } from "@/lib/theme";

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 1000 * 60 * 5,
        // A 4xx is the API's answer (bad token, not found, refused): asking again won't change it.
        // Retry once only for a network error or a 5xx.
        retry: (failureCount, error) =>
          failureCount < 1 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
      },
      mutations: {
        throwOnError: false,
      },
    },
  });
}

let browserQueryClient: QueryClient | undefined;

// One client per browser tab; a fresh one per server render so requests never share a cache.
function getQueryClient() {
  if (typeof window === "undefined") return makeQueryClient();
  browserQueryClient ??= makeQueryClient();
  return browserQueryClient;
}

function PrivacyRouteTracker() {
  const pathname = usePathname();
  useEffect(rememberPageForPrivacy, [pathname]);
  return null;
}

export function Providers({ children }: { children: React.ReactNode }) {
  // Light / dark mode on every page (lib/theme.ts).
  useSiteTheme();
  return (
    <QueryClientProvider client={getQueryClient()}>
      <Suspense fallback={null}>
        <PrivacyRouteTracker />
      </Suspense>
      <SiteProvider>
        <LanguageProvider>{children}</LanguageProvider>
      </SiteProvider>
      <ReactQueryDevtools initialIsOpen={false} />
    </QueryClientProvider>
  );
}
