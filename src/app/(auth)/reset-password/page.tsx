import { Suspense } from "react";
import type { Metadata } from "next";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { NOINDEX_NOFOLLOW } from "@/lib/seo/page-seo";

// The link carries a reset token: never indexed, and its links never followed.
export const metadata: Metadata = { robots: NOINDEX_NOFOLLOW };

export default function ResetPasswordPage() {
  return (
    <Suspense>
      <ResetPasswordForm />
    </Suspense>
  );
}
