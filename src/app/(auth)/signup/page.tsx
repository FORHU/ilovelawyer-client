import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { signUpPath } from "@/lib/auth/after-sign-in";
import { hasSessionCookie } from "@/lib/auth/session-hint";
import { siteForHost } from "@/lib/tenant/resolve-host";
import { SITES } from "@/lib/tenant/sites";

// Sign up lives as a tab on the unified /login page; this route keeps /signup links working, the
// ones from ilovelawyer.com among them (app/handoff/story). A client who's already signed in has
// nothing to sign up for: they go on to a new case, with any story they brought.
export default async function SignupRedirect() {
  const h = await headers();
  const site = SITES[siteForHost(h.get("x-forwarded-host") ?? h.get("host"))];
  redirect(signUpPath({ hasSession: hasSessionCookie(h.get("cookie")), storyIntake: site.storyIntake === "open" }));
}
