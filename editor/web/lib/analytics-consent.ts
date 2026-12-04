"use client";

export type AnalyticsConsent = "granted" | "denied";

export const ANALYTICS_CONSENT_STORAGE_KEY = "pm-analytics-consent-v2";
const previousConsentKey = "pm-analytics-consent-v1";
export const ANALYTICS_SETTINGS_EVENT = "pm:analytics-settings";

export function readAnalyticsConsent(): AnalyticsConsent | null {
  if (typeof window === "undefined") return null;
  try {
    const value = window.localStorage.getItem(ANALYTICS_CONSENT_STORAGE_KEY);
    if (value === "granted" || value === "denied") return value;
    // The previous notice covered Firebase only. Preserve refusals across the change.
    return window.localStorage.getItem(previousConsentKey) === "denied" ? "denied" : null;
  } catch {
    return null;
  }
}

export function writeAnalyticsConsent(consent: AnalyticsConsent): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ANALYTICS_CONSENT_STORAGE_KEY, consent);
  } catch {
    /* Browser storage is optional; keep the current-session choice in React state. */
  }
}

export function openAnalyticsSettings(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(ANALYTICS_SETTINGS_EVENT));
}
