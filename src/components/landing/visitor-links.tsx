"use client";

import type { ComponentProps } from "react";
import Link from "next/link";
import { useSignedInVisitor } from "@/components/site/visitor-provider";
import { SIGNED_IN_PATH, startCasePath } from "@/lib/auth/after-sign-in";
import { keepTypedStory } from "@/lib/marketing/search-prefill";
import { startNewCase } from "@/lib/wizard-store";

type LinkProps = Omit<ComponentProps<typeof Link>, "href">;

/** Starting a case from a public page: where it goes, and what to do on the way. What's typed in the
 * hero's box goes along, and a signed-in client gets a new case rather than the one left open. */
export function useStartCase() {
  const signedIn = useSignedInVisitor();
  return {
    href: startCasePath(signedIn),
    prepare: () => {
      keepTypedStory();
      if (signedIn) startNewCase();
    },
  };
}

/** Every "Start a case" button on the landing and legal pages. */
export function StartCaseLink({ onClick, ...props }: LinkProps) {
  const { href, prepare } = useStartCase();
  return (
    <Link
      {...props}
      href={href}
      onClick={(e) => {
        // Opened in another tab, the case starts there: this tab keeps what it has.
        if (!(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) prepare();
        onClick?.(e);
      }}
    />
  );
}

/** Sign in, or My cases for someone already signed in. */
export function AccountLink({ signIn, myCases, ...props }: Omit<LinkProps, "children"> & { signIn: string; myCases: string }) {
  const signedIn = useSignedInVisitor();
  return (
    <Link {...props} href={signedIn ? SIGNED_IN_PATH : "/login"}>
      {signedIn ? myCases : signIn}
    </Link>
  );
}
