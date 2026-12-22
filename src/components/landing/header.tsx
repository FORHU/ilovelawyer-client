"use client";

import { useEffect, useRef, useState, type MouseEvent, type RefObject } from "react";
import { Responsive } from "@/components/device/responsive";
import { restoreSession } from "@/lib/auth/api";
import { useSession } from "@/lib/auth/session";
import { solidHeaderStart } from "@/lib/marketing/landing-nav";
import { useAnchorScroll } from "./use-anchor-scroll";
import { ScrollTrigger, useGSAP } from "./use-gsap-setup";
import { LandingHeaderDesktop } from "./header.desktop";
import { LandingHeaderMobile } from "./header.mobile";

export interface HeaderViewProps {
  solid: boolean;
  /** A client is signed in on this browser: the account links lead to My cases and a new case. */
  signedIn: boolean;
  onAnchor: (e: MouseEvent<HTMLAnchorElement>) => void;
  /** The <header> itself, measured for when it turns solid. */
  headerRef: RefObject<HTMLElement | null>;
}

/** The fixed header: see-through over the hero, solid once scrolled past most of it, and solid by the
 * time the hero has scrolled out from under it. */
export function LandingHeader() {
  const [solid, setSolid] = useState(false);
  const onAnchor = useAnchorScroll();
  const headerRef = useRef<HTMLElement>(null);
  // Once per page load: settles straight to signed out, with no request, when this browser has no
  // session hint; otherwise resumes the session from the refresh cookie.
  useEffect(() => {
    void restoreSession();
  }, []);
  const signedIn = useSession((s) => s.status === "signedIn");

  useGSAP(() => {
    ScrollTrigger.create({
      start: () => {
        const hero = document.getElementById("top");
        const heroBottom = hero ? hero.getBoundingClientRect().bottom + window.scrollY : null;
        return solidHeaderStart({
          viewportHeight: window.innerHeight,
          heroBottom,
          headerHeight: headerRef.current?.offsetHeight ?? 0,
        });
      },
      end: "max",
      invalidateOnRefresh: true,
      onToggle: (self) => setSolid(self.isActive),
    });
  });

  const view = { solid, signedIn, onAnchor, headerRef };
  return <Responsive desktop={<LandingHeaderDesktop {...view} />} mobile={<LandingHeaderMobile {...view} />} />;
}
