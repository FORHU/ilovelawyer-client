import type { PrivacyNotice } from "./privacy";

/**
 * The Philippine privacy notice (Data Privacy Act of 2012, RA 10173). null until PH counsel and the
 * DPO details are in (#207, PH Q1-Q2); /privacy shows "being prepared" on PH until then, never the
 * UK text. Never build this from PRIVACY_SECTIONS: that names the ICO and UK GDPR.
 */
export const PRIVACY_PH: PrivacyNotice | null = null;
