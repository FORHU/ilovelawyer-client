"use client";

import { useEffect, useRef, useState } from "react";
import type { Stripe, StripeElements } from "@stripe/stripe-js";
import { loadStripe } from "@stripe/stripe-js/pure";
import { Button } from "@/components/ui/button";
import { ErrorBox } from "@/components/ui/banner";

import { useT } from "@/components/site/language-provider";
const stripes = new Map<string, Promise<Stripe | null>>();

/** One Stripe.js per publishable key, loaded on first use (it's a script from js.stripe.com). A load
 * that fails (a network blip, an ad blocker) isn't kept, so the next attempt loads it again. */
function stripeFor(publishableKey: string) {
  let stripe = stripes.get(publishableKey);
  if (!stripe) {
    stripe = loadStripe(publishableKey).then(
      (loaded) => {
        if (!loaded) stripes.delete(publishableKey);
        return loaded;
      },
      (err: unknown) => {
        stripes.delete(publishableKey);
        throw err;
      },
    );
    stripes.set(publishableKey, stripe);
  }
  return stripe;
}

/**
 * Stripe's Payment Element for a PaymentIntent the API made (paying a lawyer's quotation). The client
 * types their card into Stripe's iframe, so card details never reach our code or our API. Confirming
 * stays on the page for cards; a method that has to leave the page comes back to `returnUrl`. Calls
 * onPaid once Stripe has the payment (or is still processing it); the caller then asks the API, which
 * settles it. Calls onFailed when the form can't load (the intent has already ended, or Stripe.js
 * didn't load), so the caller can offer to start again.
 */
export function StripePaymentElement({
  clientSecret,
  publishableKey,
  returnUrl,
  payLabel,
  onPaid,
  onFailed,
}: {
  clientSecret: string;
  publishableKey: string;
  returnUrl: string;
  payLabel: string;
  onPaid: () => void;
  onFailed?: () => void;
}) {
  const t = useT();
  const container = useRef<HTMLDivElement>(null);
  const stripeRef = useRef<Stripe | null>(null);
  const elementsRef = useRef<StripeElements | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState("");
  // The latest onFailed, read by the loading effect without making it run again.
  const onFailedRef = useRef(onFailed);
  useEffect(() => {
    onFailedRef.current = onFailed;
  });

  useEffect(() => {
    const failed = () => {
      setState("failed");
      onFailedRef.current?.();
    };
    let cancelled = false;
    let unmount: (() => void) | null = null;
    void (async () => {
      try {
        const stripe = await stripeFor(publishableKey);
        if (!stripe) throw new Error("Stripe didn't load");
        if (cancelled || !container.current) return;
        const elements = stripe.elements({ clientSecret, appearance: { theme: "stripe" } });
        const payment = elements.create("payment");
        payment.mount(container.current);
        payment.on("ready", () => !cancelled && setState("ready"));
        // E.g. a client secret whose intent already succeeded or was cancelled. Unhandled, Stripe only logs it.
        payment.on("loaderror", (event) => {
          console.error("Stripe's payment form couldn't load", event.error);
          if (!cancelled) failed();
        });
        stripeRef.current = stripe;
        elementsRef.current = elements;
        unmount = () => {
          try {
            payment.destroy();
          } catch {
            // Already torn down (after a load error, say): nothing left to clean up.
          }
        };
      } catch (err) {
        console.error("Stripe's payment form couldn't load", err);
        if (!cancelled) failed();
      }
    })();
    return () => {
      cancelled = true;
      unmount?.();
    };
  }, [clientSecret, publishableKey]);

  async function confirm() {
    const stripe = stripeRef.current;
    const elements = elementsRef.current;
    if (!stripe || !elements) return;
    setPaying(true);
    setError("");
    try {
      const { error: failed } = await stripe.confirmPayment({ elements, redirect: "if_required", confirmParams: { return_url: returnUrl } });
      if (failed) {
        setError(failed.message ?? t("Your payment didn't go through. Try another card."));
        return;
      }
    } catch (err) {
      // Stripe threw rather than answering (the form was torn down, or an integration error).
      console.error("Stripe's payment confirmation failed", err);
      setError(t("Your payment couldn't be sent. Try again."));
      return;
    } finally {
      setPaying(false);
    }
    onPaid();
  }

  return (
    <div className="flex flex-col gap-3">
      {state === "loading" && <div className="py-6 text-center text-[13px] text-muted">{t("Loading the secure payment form…")}</div>}
      {state === "failed" && <ErrorBox message={t("The payment form couldn't load. Check your connection and try again.")} />}
      <div ref={container} />
      {error && <ErrorBox message={error} />}
      {state === "ready" && (
        <Button variant="dark" className="!h-[46px] !text-sm !font-semibold" disabled={paying} onClick={() => void confirm()}>
          {paying ? t("Paying…") : payLabel}
        </Button>
      )}
    </div>
  );
}
