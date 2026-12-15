"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Mail } from "lucide-react";
import { AuthFrame } from "@/components/auth/auth-frame";
import {
  Field,
  FormError,
  FormNotice,
  PasswordInput,
  inputClass,
  labelClass,
  primaryButtonClass,
  textButtonClass,
} from "@/components/auth/form-parts";
import { GoogleButton, GoogleDivider } from "@/components/auth/google-button";
import { PasswordRequirements } from "@/components/auth/password-requirements";
import { TermsReviewDialog } from "@/components/auth/terms-review-dialog";
import { AgeConfirmationCheckbox, AgeConfirmationDialog } from "@/components/auth/age-confirmation";
import { CheckboxWithLinks } from "@/components/ui/checkbox";
import { normalizeEmail } from "@/lib/auth/api";
import {
  AGE_CONFIRMATION_REQUIRED,
  EMAIL_REGISTERED_AS_LAWYER,
  authErrorMessage,
  isApiError,
  isLawyerAccountError,
  isPasswordUpdateRequired,
  wrongSiteUrl,
} from "@/lib/auth/errors";
import {
  signedInPath,
  useCancelSignupMutation,
  useForgotPasswordMutation,
  useGoogleLinkMutation,
  useGoogleLoginMutation,
  useLoginMutation,
  useRestoreSessionQuery,
  useSendOtpMutation,
  useSignupMutation,
  useUpdateRequiredPasswordMutation,
  useVerifyOtpMutation,
} from "@/lib/auth/mutations";
import { isPasswordValid } from "@/lib/auth/password-policy";
import { useT } from "@/components/site/language-provider";
import { useSite } from "@/components/site/site-provider";
import { msg } from "@/lib/i18n/msg";
import { rich } from "@/lib/i18n/rich";

type Tab = "signin" | "signup" | "recover";

const OTP_LENGTH = 6;
// Matches the API's EMAIL_VERIFICATION_RESEND_COOLDOWN_MS, which equals the code's 3-minute expiry:
// a new code can be asked for once the last one has expired. A resend inside it is ignored there.
const RESEND_COOLDOWN_SECONDS = 3 * 60;

/** A countdown in seconds as m:ss ("2:59"). */
function formatCountdown(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

const TABS: { key: Tab; label: string }[] = [
  { key: "signin", label: msg("Sign In") },
  { key: "signup", label: msg("Sign Up") },
  { key: "recover", label: msg("Recover") },
];

function tabFromParam(value: string | null): Tab {
  if (value === "signup") return "signup";
  if (value === "recover") return "recover";
  return "signin";
}

const DELETED_NOTICE = msg("Your account is scheduled for deletion in 30 days. Signing in again before then cancels it.");

export function UnifiedAuth() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const t = useT();
  const site = useSite();

  const loginMutation = useLoginMutation();
  const signupMutation = useSignupMutation();
  const sendOtpMutation = useSendOtpMutation();
  const verifyOtpMutation = useVerifyOtpMutation();
  const cancelSignupMutation = useCancelSignupMutation();
  const forgotPasswordMutation = useForgotPasswordMutation();
  const googleLoginMutation = useGoogleLoginMutation();
  const googleLinkMutation = useGoogleLinkMutation();
  const updatePasswordMutation = useUpdateRequiredPasswordMutation();
  const { data: sessionStatus } = useRestoreSessionQuery();

  const [tab, setTab] = useState<Tab>(() => tabFromParam(searchParams.get("tab")));
  // The new-client sign-up opens on its one-tap choices; "Continue with email" opens the form.
  const [emailOpen, setEmailOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The error is about a lawyer account: show a link to the lawyer site with it.
  const [lawyerLink, setLawyerLink] = useState(false);
  const [siteLink, setSiteLink] = useState<string | null>(null);
  // Arrived from deleting the account in the Support Chat: say what happens next.
  const [notice, setNotice] = useState<string | null>(() => (searchParams.get("deleted") === "1" ? t(DELETED_NOTICE) : null));

  // Sign in
  const [signinEmail, setSigninEmail] = useState("");
  const [signinPassword, setSigninPassword] = useState("");
  const [remember, setRemember] = useState(false);

  // Sign up
  const [name, setName] = useState("");
  const [signupEmail, setSignupEmail] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [confirmSignupPassword, setConfirmSignupPassword] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [hasReadTerms, setHasReadTerms] = useState(false);
  const [termsDialogOpen, setTermsDialogOpen] = useState(false);
  // "I am 18 or older", on a site with asksAgeConfirmation (every site).
  const [ageConfirmed, setAgeConfirmed] = useState(false);

  // Recover
  const [recoverEmail, setRecoverEmail] = useState("");
  const [recoverSent, setRecoverSent] = useState(false);

  // Email verification step: after Sign Up, or when Sign In finds the email unverified (403).
  const [otpStep, setOtpStep] = useState(false);
  const [otpEmail, setOtpEmail] = useState("");
  const [otpSource, setOtpSource] = useState<"signup" | "signin">("signup");
  const [otpDigits, setOtpDigits] = useState<string[]>(Array(OTP_LENGTH).fill(""));
  const [resendCooldown, setResendCooldown] = useState(0);
  const otpRefs = useRef<(HTMLInputElement | null)[]>([]);

  // Google sign-in. The popup's onSuccess is a single callback shared by both tabs, so which
  // remember choice was in effect when it was launched is captured in a ref rather than read
  // from (possibly stale) state inside the callback.
  const googleTokenRef = useRef<string | null>(null);
  const googleRememberRef = useRef(true);
  // The Sign Up form's 18+ box was ticked when its Google button was pressed: sent with the token,
  // so a new account there needs no extra step.
  const googleAdultRef = useRef(false);
  // Set by an AGE_CONFIRMATION_REQUIRED 428: a new account from a Google button with no 18+ box
  // beside it. The dialog asks, then retries with googleTokenRef's token.
  const [googleAgeDialogOpen, setGoogleAgeDialogOpen] = useState(false);
  // Set by a GOOGLE_LINK_REQUIRED 409 — the existing password account's email, which the
  // link step asks the password for.
  const [googleLinkEmail, setGoogleLinkEmail] = useState<string | null>(null);
  const [linkPassword, setLinkPassword] = useState("");

  // Password update step: Sign In (or the Google link step) accepted the password, but the API
  // answered a bare 428, so the account must set a new one first. The password just typed is kept
  // here and re-sent as the current one, so only the new password is asked for.
  const [passwordUpdate, setPasswordUpdate] = useState<{ email: string; currentPassword: string; remember: boolean } | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const id = setTimeout(() => setResendCooldown((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [resendCooldown]);

  // Already signed in on this browser (a live refresh cookie): skip the form.
  useEffect(() => {
    if (sessionStatus === "signedIn") router.replace(signedInPath());
  }, [sessionStatus, router]);

  function clearMessages() {
    setError(null);
    setLawyerLink(false);
    setSiteLink(null);
    setNotice(null);
  }

  function fail(err: unknown, step: Parameters<typeof authErrorMessage>[1]) {
    setError(authErrorMessage(err, step, t));
    setLawyerLink(isLawyerAccountError(err));
    setSiteLink(wrongSiteUrl(err));
  }

  function selectTab(next: Tab) {
    setTab(next);
    clearMessages();
    const params = new URLSearchParams(searchParams.toString());
    if (next === "signin") params.delete("tab");
    else params.set("tab", next);
    const query = params.toString();
    router.replace(query ? `/login?${query}` : "/login", { scroll: false });
  }

  /** Back to an empty Sign In form, once a sign-in succeeds (the session itself is set up by the
   * mutation hooks, see useCompleteSignIn). Next keeps this page mounted but hidden after navigating away
   * (cacheComponents → React <Activity>), so without this the typed password, the OTP step and
   * the email would still be here, in memory and on screen, when the page is shown again. */
  function resetForms() {
    clearMessages();
    setTab("signin");
    setSigninEmail("");
    setSigninPassword("");
    setRemember(false);
    setName("");
    setSignupEmail("");
    setSignupPassword("");
    setConfirmSignupPassword("");
    setAgreed(false);
    setHasReadTerms(false);
    setAgeConfirmed(false);
    setRecoverEmail("");
    setRecoverSent(false);
    setOtpStep(false);
    setOtpEmail("");
    setOtpDigits(Array(OTP_LENGTH).fill(""));
    setResendCooldown(0);
    setGoogleLinkEmail(null);
    setLinkPassword("");
    setGoogleAgeDialogOpen(false);
    googleTokenRef.current = null;
    googleAdultRef.current = false;
    setPasswordUpdate(null);
    setNewPassword("");
    setConfirmNewPassword("");
  }

  function openPasswordUpdate(email: string, currentPassword: string, keepSession: boolean) {
    clearMessages();
    setNewPassword("");
    setConfirmNewPassword("");
    setPasswordUpdate({ email, currentPassword, remember: keepSession });
  }

  function leavePasswordUpdate() {
    setPasswordUpdate(null);
    setNewPassword("");
    setConfirmNewPassword("");
    setSigninPassword("");
    clearMessages();
  }

  function handlePasswordUpdate(e: React.SyntheticEvent) {
    e.preventDefault();
    if (!passwordUpdate) return;
    clearMessages();
    if (!isPasswordValid(newPassword)) {
      setError(t("Password does not meet the requirements below."));
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError(t("Passwords do not match."));
      return;
    }
    updatePasswordMutation.mutate(
      { ...passwordUpdate, newPassword },
      {
        onSuccess: resetForms,
        onError: (err) => {
          // The kept password no longer works here (changed meanwhile, or already updated): only a
          // fresh Sign In can go on.
          if (isApiError(err) && (err.status === 401 || err.status === 409)) leavePasswordUpdate();
          fail(err, "update");
        },
      },
    );
  }

  function openOtp(email: string, source: "signup" | "signin") {
    setOtpEmail(normalizeEmail(email));
    setOtpSource(source);
    setOtpDigits(Array(OTP_LENGTH).fill(""));
    setOtpStep(true);
    setResendCooldown(RESEND_COOLDOWN_SECONDS);
  }

  function handleSignIn(e: React.SyntheticEvent) {
    e.preventDefault();
    clearMessages();
    loginMutation.mutate(
      { email: signinEmail, password: signinPassword, remember },
      {
        onSuccess: resetForms,
        onError: (err) => {
          if (isApiError(err) && err.status === 403) {
            // Right password, unverified email: verify it here, then the session starts.
            openOtp(signinEmail, "signin");
            setNotice(t("Verify your email to finish signing in. We sent a new code to your inbox."));
            sendOtpMutation.mutate(signinEmail, { onError: (sendErr) => fail(sendErr, "otp") });
          } else if (isPasswordUpdateRequired(err)) {
            openPasswordUpdate(signinEmail, signinPassword, remember);
          } else {
            fail(err, "signin");
          }
        },
      },
    );
  }

  function handleSignUp(e: React.SyntheticEvent) {
    e.preventDefault();
    clearMessages();
    if (!isPasswordValid(signupPassword)) {
      setError(t("Password does not meet the requirements below."));
      return;
    }
    if (signupPassword !== confirmSignupPassword) {
      setError(t("Passwords do not match."));
      return;
    }
    if (!agreed) {
      setError(t("You must agree to the Terms of Service."));
      return;
    }
    if (site.asksAgeConfirmation && !ageConfirmed) {
      setError(t("Confirm that you are 18 or older to create an account."));
      return;
    }
    signupMutation.mutate(
      { name, email: signupEmail, password: signupPassword, confirmedAdult: site.asksAgeConfirmation && ageConfirmed },
      {
        onSuccess: () => {
          openOtp(signupEmail, "signup");
          sendOtpMutation.mutate(signupEmail, { onError: (err) => fail(err, "otp") });
        },
        onError: (err) => {
          fail(err, "signup");
          if (isApiError(err) && err.code === EMAIL_REGISTERED_AS_LAWYER) document.getElementById("signup-email")?.focus();
        },
      },
    );
  }

  function submitGoogle(idToken: string, remember: boolean, confirmedAdult: boolean) {
    clearMessages();
    googleLoginMutation.mutate(
      { idToken, remember, confirmedAdult },
      {
        onSuccess: resetForms,
        onError: (err) => {
          // An existing password account owns this email — offer to connect Google to it,
          // which requires that account's password (AuthSvc.linkGoogle).
          if (isApiError(err) && err.code === "GOOGLE_LINK_REQUIRED" && typeof err.body?.email === "string") {
            setLinkPassword("");
            setGoogleLinkEmail(err.body.email);
            return;
          }
          // A new account here must confirm 18+ first; nothing was created. Ask, keeping the token.
          if (isApiError(err) && err.code === AGE_CONFIRMATION_REQUIRED && err.status === 428 && !confirmedAdult) {
            setGoogleAgeDialogOpen(true);
            return;
          }
          googleTokenRef.current = null;
          setGoogleAgeDialogOpen(false);
          fail(err, tab === "signup" ? "signup" : "signin");
        },
      },
    );
  }

  function confirmGoogleAge() {
    const idToken = googleTokenRef.current;
    if (!idToken) {
      setGoogleAgeDialogOpen(false);
      return;
    }
    submitGoogle(idToken, googleRememberRef.current, true);
  }

  function cancelGoogleAge() {
    googleTokenRef.current = null;
    setGoogleAgeDialogOpen(false);
  }

  const googleButtonProps = {
    beforeLogin: () => {
      clearMessages();
      googleRememberRef.current = tab === "signin" ? remember : true;
      googleAdultRef.current = tab === "signup" && site.asksAgeConfirmation && ageConfirmed;
    },
    onToken: (token: string) => {
      googleTokenRef.current = token;
      submitGoogle(token, googleRememberRef.current, googleAdultRef.current);
    },
    onError: () => setError(t("Couldn't connect to Google. Try again.")),
    pending: googleLoginMutation.isPending,
  };

  function exitGoogleLink() {
    googleTokenRef.current = null;
    setGoogleLinkEmail(null);
    setLinkPassword("");
    clearMessages();
  }

  function handleGoogleLink(e: React.SyntheticEvent) {
    e.preventDefault();
    const idToken = googleTokenRef.current;
    if (!idToken || !googleLinkEmail) return;
    clearMessages();
    googleLinkMutation.mutate(
      { idToken, password: linkPassword, remember: googleRememberRef.current },
      {
        onSuccess: () => {
          setGoogleLinkEmail(null);
          setLinkPassword("");
          resetForms();
        },
        onError: (err) => {
          // The account's password is right but out of date: update it first. That signs in with
          // the password; Google can be connected from the next sign-in.
          if (isPasswordUpdateRequired(err)) {
            const email = googleLinkEmail;
            const currentPassword = linkPassword;
            googleTokenRef.current = null;
            setGoogleLinkEmail(null);
            setLinkPassword("");
            openPasswordUpdate(email, currentPassword, googleRememberRef.current);
            return;
          }
          fail(err, "signin");
        },
      },
    );
  }

  function handleOtpDigitChange(index: number, value: string) {
    const digit = value.replace(/\D/g, "").slice(-1);
    setOtpDigits((prev) => {
      const next = [...prev];
      next[index] = digit;
      return next;
    });
    if (digit && index < OTP_LENGTH - 1) otpRefs.current[index + 1]?.focus();
  }

  function handleOtpKeyDown(index: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace" && !otpDigits[index] && index > 0) otpRefs.current[index - 1]?.focus();
  }

  function handleOtpPaste(index: number, e: React.ClipboardEvent<HTMLInputElement>) {
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "");
    if (!pasted) return;
    e.preventDefault();
    setOtpDigits((prev) => {
      const next = [...prev];
      for (let i = 0; i < pasted.length && index + i < OTP_LENGTH; i++) {
        next[index + i] = pasted.charAt(i);
      }
      return next;
    });
    otpRefs.current[Math.min(index + pasted.length, OTP_LENGTH - 1)]?.focus();
  }

  function handleVerifyOtp() {
    clearMessages();
    verifyOtpMutation.mutate(
      { email: otpEmail, code: otpDigits.join(""), source: otpSource },
      {
        onSuccess: resetForms,
        onError: (err) => {
          fail(err, "otp");
          // The code is used up after too many wrong tries: start over with a fresh one.
          if (isApiError(err) && /too many/i.test(err.message)) {
            setOtpDigits(Array(OTP_LENGTH).fill(""));
            setResendCooldown(0);
          }
        },
      },
    );
  }

  function handleResendOtp() {
    if (resendCooldown > 0) return;
    clearMessages();
    setResendCooldown(RESEND_COOLDOWN_SECONDS);
    sendOtpMutation.mutate(otpEmail, {
      onSuccess: () => setNotice(t("We sent a new code to {email}.", { email: otpEmail })),
      onError: (err) => fail(err, "otp"),
    });
  }

  function leaveOtp() {
    setOtpStep(false);
    if (otpSource === "signup") {
      // Frees the address right away; the API only ever deletes an unverified, pending signup.
      cancelSignupMutation.mutate(otpEmail);
      selectTab("signup");
    } else {
      selectTab("signin");
    }
  }

  function handleRecover(e: React.SyntheticEvent) {
    e.preventDefault();
    clearMessages();
    forgotPasswordMutation.mutate(recoverEmail, {
      onSuccess: () => setRecoverSent(true),
      onError: (err) => fail(err, "recover"),
    });
  }

  const otpComplete = otpDigits.every((d) => d !== "");

  // Reached from the new-client Welcome (/start): the same sign-up, worded as step 1 of 2, with
  // Google first.
  const onboarding = tab === "signup" && searchParams.get("flow") === "start" && site.storyIntake === "open";

  const heading = otpStep
    ? t("Verify Your Email")
    : passwordUpdate
      ? t("Update Your Password")
    : googleLinkEmail
      ? t("Connect Google")
      : onboarding
      ? t("Save your case to your own account")
      : tab === "signup"
      ? t("Create Your Account")
      : tab === "recover"
        ? recoverSent
          ? t("Instructions Sent")
          : t("Account Recovery")
        : t("Welcome Back");
  const subheading = otpStep ? (
    rich(t("Enter the 6-digit code sent to {email}"), { email: <span className="font-semibold text-ink">{otpEmail}</span> })
  ) : passwordUpdate ? (
    rich(t("The password for {email} no longer meets our security requirements. Choose a new one to finish signing in."), {
      email: <span className="font-semibold text-ink">{passwordUpdate.email}</span>,
    })
  ) : googleLinkEmail ? (
    rich(t("An account already exists for {email}. Enter its password to connect Google."), {
      email: <span className="font-semibold text-ink">{googleLinkEmail}</span>,
    })
  ) : tab === "recover" ? (
    recoverSent ? (
      t("Check your email for the recovery link.")
    ) : (
      t("Enter your email to receive secure recovery instructions.")
    )
  ) : tab === "signin" ? (
    t("Sign in to pick up your cases.")
  ) : onboarding ? (
    <>
      <span className="mb-1 block text-[14px] font-medium text-ink-2">{t("Step {n} of {total}", { n: 1, total: 2 })}</span>
      {t("One tap. You can come back and add more any time.")}
    </>
  ) : null;

  return (
    <AuthFrame heading={heading} subheading={subheading}>
      {otpStep ? (
        <div className="flex flex-col gap-6">
          <div className="flex w-full justify-between gap-3">
            {otpDigits.map((digit, i) => (
              <input
                key={i}
                ref={(el) => {
                  otpRefs.current[i] = el;
                }}
                type="text"
                inputMode="numeric"
                autoComplete={i === 0 ? "one-time-code" : "off"}
                aria-label={t("Digit {n} of {total}", { n: i + 1, total: OTP_LENGTH })}
                maxLength={1}
                value={digit}
                onChange={(e) => handleOtpDigitChange(i, e.target.value)}
                onKeyDown={(e) => handleOtpKeyDown(i, e)}
                onPaste={(e) => handleOtpPaste(i, e)}
                className="h-14 w-12 rounded-xl border border-b-2 border-line bg-transparent text-center text-xl font-semibold text-ink outline-none transition-colors focus:border-gold"
              />
            ))}
          </div>

          <FormNotice message={notice} />
          <FormError message={error} lawyerLink={lawyerLink} siteLink={siteLink} />

          <button
            type="button"
            disabled={!otpComplete || verifyOtpMutation.isPending}
            onClick={handleVerifyOtp}
            className={primaryButtonClass}
          >
            {verifyOtpMutation.isPending ? t("Verifying…") : t("Verify & Continue")}
          </button>

          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={handleResendOtp}
              disabled={resendCooldown > 0 || sendOtpMutation.isPending}
              className={textButtonClass}
            >
              {resendCooldown > 0 ? t("Resend in {time}", { time: formatCountdown(resendCooldown) }) : t("Resend Code")}
            </button>
            <button type="button" onClick={leaveOtp} className={textButtonClass}>
              {otpSource === "signup" ? t("Use a different email") : t("Back to sign in")}
            </button>
          </div>
        </div>
      ) : passwordUpdate ? (
        <form onSubmit={handlePasswordUpdate} className="flex flex-col gap-5">
          {/* For the browser's password manager: which account the new password belongs to. */}
          <input type="email" autoComplete="username" value={passwordUpdate.email} readOnly hidden />

          <div className="flex flex-col gap-2">
            <label htmlFor="update-password" className={labelClass}>
              {t("New Password")}
            </label>
            <PasswordInput
              id="update-password"
              value={newPassword}
              onChange={setNewPassword}
              placeholder={t("Create a password")}
              autoComplete="new-password"
            />
            {newPassword && <PasswordRequirements password={newPassword} />}
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor="update-confirm" className={labelClass}>
              {t("Confirm Password")}
            </label>
            <PasswordInput
              id="update-confirm"
              value={confirmNewPassword}
              onChange={setConfirmNewPassword}
              placeholder={t("Re-enter your password")}
              autoComplete="new-password"
            />
            {confirmNewPassword && newPassword !== confirmNewPassword && (
              <p className="text-xs text-error">{t("Passwords do not match.")}</p>
            )}
          </div>

          <FormError message={error} lawyerLink={lawyerLink} siteLink={siteLink} />

          <button
            type="submit"
            disabled={updatePasswordMutation.isPending || !isPasswordValid(newPassword) || newPassword !== confirmNewPassword}
            className={primaryButtonClass}
          >
            {updatePasswordMutation.isPending ? t("Saving…") : t("Save Password")}
          </button>

          <button type="button" onClick={leavePasswordUpdate} className={textButtonClass}>
            {t("Back to sign in")}
          </button>
        </form>
      ) : googleLinkEmail ? (
        <form onSubmit={handleGoogleLink} className="flex flex-col gap-6">
          <Field id="google-link-password" label={t("Password")}>
            <PasswordInput
              id="google-link-password"
              value={linkPassword}
              onChange={setLinkPassword}
              placeholder={t("Enter the account's password")}
              autoComplete="current-password"
            />
          </Field>

          <FormError message={error} lawyerLink={lawyerLink} siteLink={siteLink} />

          <button type="submit" disabled={googleLinkMutation.isPending} className={primaryButtonClass}>
            {googleLinkMutation.isPending ? t("Connecting…") : t("Connect Google")}
          </button>

          <button type="button" onClick={exitGoogleLink} className={textButtonClass}>
            {t("Back to sign in")}
          </button>
        </form>
      ) : (
        <>
          {onboarding && !emailOpen && (
            <div className="flex flex-col gap-3">
              <GoogleButton {...googleButtonProps} />
              <button
                type="button"
                onClick={() => setEmailOpen(true)}
                className="flex w-full cursor-pointer items-center justify-center gap-3 rounded-xl border border-line bg-transparent py-4 text-base text-ink transition-colors hover:border-gold"
              >
                <Mail size={18} aria-hidden="true" />
                {t("Continue with email")}
              </button>
              <FormError message={error} lawyerLink={lawyerLink} siteLink={siteLink} />
              <p className="pt-1 text-center text-[13px] text-ink-2">{t("We never post or message anyone for you.")}</p>
              <button type="button" onClick={() => selectTab("signin")} className="min-h-11 text-[14px] font-medium text-ink-2 underline underline-offset-4 hover:text-ink">
                {t("I already have an account")}
              </button>
            </div>
          )}

          {onboarding && emailOpen && (
            <button
              type="button"
              onClick={() => setEmailOpen(false)}
              className="-mt-2 flex min-h-11 items-center self-start text-[14px] font-medium text-ink-2 underline underline-offset-4 hover:text-ink"
            >
              {t("Other ways to sign up")}
            </button>
          )}

          {/* Tab navigation */}
          {!onboarding && (
          <div role="tablist" className="flex gap-8 border-b border-line pb-px">
            {TABS.map(({ key, label }) => {
              const active = tab === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => selectTab(key)}
                  className={`relative cursor-pointer border-0 bg-transparent pb-3.5 text-xs uppercase tracking-[1.2px] transition-colors ${
                    active ? "font-semibold text-ink" : "font-normal text-muted hover:text-ink"
                  }`}
                >
                  {t(label)}
                  {active && <div className="absolute inset-x-0 bottom-0 h-0.5 bg-ink" />}
                </button>
              );
            })}
          </div>
          )}

          {tab === "signin" && (
            <form onSubmit={handleSignIn} className="flex flex-col gap-6">
              <Field id="signin-email" label={t("Email Address")}>
                <input
                  id="signin-email"
                  type="email"
                  autoComplete="email"
                  value={signinEmail}
                  onChange={(e) => setSigninEmail(e.target.value)}
                  placeholder={t("name@example.com")}
                  required
                  className={inputClass}
                />
              </Field>

              <Field id="signin-password" label={t("Password")}>
                <PasswordInput
                  id="signin-password"
                  value={signinPassword}
                  onChange={setSigninPassword}
                  placeholder={t("Enter your password")}
                  autoComplete="current-password"
                />
              </Field>

              <div className="flex items-center justify-between">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={remember}
                  onClick={() => setRemember(!remember)}
                  className="group flex cursor-pointer items-center gap-2 border-0 bg-transparent p-0"
                >
                  <span className="relative size-4 shrink-0 border-2 border-line bg-surface transition-colors group-hover:border-gold">
                    {remember && <span className="absolute inset-0.5 bg-ink" />}
                  </span>
                  <span className="text-[10px] uppercase tracking-[0.5px] text-muted">{t("Remember Session")}</span>
                </button>

                <button
                  type="button"
                  onClick={() => selectTab("recover")}
                  className="cursor-pointer border-0 bg-transparent p-0 text-[10px] uppercase tracking-[0.5px] text-muted underline-offset-2 transition-colors hover:text-gold hover:underline"
                >
                  {t("Forgot password?")}
                </button>
              </div>

              <FormError message={error} lawyerLink={lawyerLink} siteLink={siteLink} />

              <button type="submit" disabled={loginMutation.isPending} className={primaryButtonClass}>
                {loginMutation.isPending ? t("Signing In…") : t("Sign In")}
              </button>

              <GoogleDivider />
              <GoogleButton {...googleButtonProps} />
            </form>
          )}

          {tab === "signup" && (!onboarding || emailOpen) && (
            <form onSubmit={handleSignUp} className="flex flex-col gap-5">
              <Field id="signup-name" label={t("Full Name")}>
                <input
                  id="signup-name"
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t("E.g. Juan dela Cruz")}
                  required
                  className={inputClass}
                />
              </Field>

              <Field id="signup-email" label={t("Email Address")}>
                <input
                  id="signup-email"
                  type="email"
                  autoComplete="email"
                  value={signupEmail}
                  onChange={(e) => setSignupEmail(e.target.value)}
                  placeholder={t("juan.cruz@example.com")}
                  required
                  className={inputClass}
                />
              </Field>

              <div className="flex flex-col gap-2">
                <label htmlFor="signup-password" className={labelClass}>
                  {t("Password")}
                </label>
                <PasswordInput
                  id="signup-password"
                  value={signupPassword}
                  onChange={setSignupPassword}
                  placeholder={t("Create a password")}
                  autoComplete="new-password"
                />
                {signupPassword && <PasswordRequirements password={signupPassword} />}
              </div>

              <div className="flex flex-col gap-2">
                <label htmlFor="signup-confirm" className={labelClass}>
                  {t("Confirm Password")}
                </label>
                <PasswordInput
                  id="signup-confirm"
                  value={confirmSignupPassword}
                  onChange={setConfirmSignupPassword}
                  placeholder={t("Re-enter your password")}
                  autoComplete="new-password"
                />
                {confirmSignupPassword && signupPassword !== confirmSignupPassword && (
                  <p className="text-xs text-error">{t("Passwords do not match.")}</p>
                )}
              </div>

              <CheckboxWithLinks
                checked={agreed}
                label={t("Agree to the Terms of Service")}
                title={hasReadTerms ? t("Agree to the Terms of Service") : t("Please read the Terms of Service before agreeing.")}
                dimmed={!hasReadTerms}
                onClick={() => (hasReadTerms ? setAgreed(!agreed) : setTermsDialogOpen(true))}
              >
                {rich(t("I agree to the {terms}."), {
                  terms: (
                    // A link inside the sentence: the phones' 44px button rule would make its line
                    // 44px tall and push the label off the box's line (data-no-tap).
                    <button
                      type="button"
                      onClick={() => setTermsDialogOpen(true)}
                      data-no-tap
                      className="cursor-pointer border-0 bg-transparent p-0 text-base font-semibold text-ink underline-offset-2 transition-colors hover:text-gold hover:underline"
                    >
                      {t("Terms of Service")}
                    </button>
                  ),
                })}
              </CheckboxWithLinks>

              {site.asksAgeConfirmation && <AgeConfirmationCheckbox checked={ageConfirmed} onChange={setAgeConfirmed} />}

              {site.code === "KR" && (
                <p className="text-sm">
                  {rich(t("Your case files may be stored outside Korea. See the {privacy} for how they are stored and transferred."), {
                    privacy: (
                      <a href="/privacy" target="_blank" rel="noreferrer" className="underline">
                        {t("Privacy Policy")}
                      </a>
                    ),
                  })}
                </p>
              )}
              <TermsReviewDialog
                open={termsDialogOpen}
                onOpenChange={setTermsDialogOpen}
                onAgree={() => {
                  setHasReadTerms(true);
                  setAgreed(true);
                }}
              />

              <FormError message={error} lawyerLink={lawyerLink} siteLink={siteLink} />

              <button
                type="submit"
                disabled={
                  signupMutation.isPending ||
                  !isPasswordValid(signupPassword) ||
                  (confirmSignupPassword !== "" && signupPassword !== confirmSignupPassword)
                }
                className={`${primaryButtonClass} font-semibold tracking-[1.6px]`}
              >
                {signupMutation.isPending ? t("Creating Account…") : t("Create Account")}
              </button>

              {!onboarding && (
                <>
                  <GoogleDivider />
                  <GoogleButton {...googleButtonProps} />
                </>
              )}
            </form>
          )}

          {tab === "recover" &&
            (!recoverSent ? (
              <form onSubmit={handleRecover} className="flex flex-col gap-6">
                <Field id="recover-email" label={t("Email Address")}>
                  <input
                    id="recover-email"
                    type="email"
                    autoComplete="email"
                    value={recoverEmail}
                    onChange={(e) => setRecoverEmail(e.target.value)}
                    placeholder={t("name@example.com")}
                    required
                    className={inputClass}
                  />
                </Field>

                <FormError message={error} lawyerLink={lawyerLink} siteLink={siteLink} />

                <button type="submit" disabled={forgotPasswordMutation.isPending} className={primaryButtonClass}>
                  {forgotPasswordMutation.isPending ? t("Sending…") : t("Send Reset Link")}
                </button>
              </form>
            ) : (
              <div className="flex flex-col items-center gap-8 py-4">
                <div className="flex size-20 items-center justify-center rounded-full border border-gold">
                  <Mail size={36} className="text-gold" strokeWidth={1.5} aria-hidden />
                </div>
                <p className="max-w-90 text-center text-base leading-6.5 text-muted">
                  {rich(t("If an account exists for {email}, we've sent it a secure recovery link. The link works for one hour."), {
                    email: <span className="font-semibold text-ink">{recoverEmail}</span>,
                  })}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setRecoverSent(false);
                    selectTab("signin");
                  }}
                  className={`${primaryButtonClass} rounded-none`}
                >
                  {t("Back to Sign In")}
                </button>
              </div>
            ))}
        </>
      )}

      {site.asksAgeConfirmation && (
        <AgeConfirmationDialog
          open={googleAgeDialogOpen}
          pending={googleLoginMutation.isPending}
          onConfirm={confirmGoogleAge}
          onCancel={cancelGoogleAge}
        />
      )}
    </AuthFrame>
  );
}
