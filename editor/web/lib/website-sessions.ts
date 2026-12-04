import { readAnalyticsConsent } from "./analytics-consent";

const optOutKey = "pm-website-session-opt-out";
const preferenceEvent = "pm:website-session-preference";
const siteOrigins = new Set([
  "https://powermonitor.net",
  "https://www.powermonitor.net",
  "https://gridmap.corvinhartmann.com",
  "https://entsomonitor.web.app",
  "https://entsomonitor.firebaseapp.com",
]);
let storageWriteFailed = false;

export function websiteSessionPreference() {
  if (typeof window === "undefined") return "loading";
  const browser = window.navigator as Navigator & {
    globalPrivacyControl?: boolean;
    msDoNotTrack?: string;
  };
  const legacyWindow = window as Window & { doNotTrack?: string };
  if (browser.globalPrivacyControl === true ||
      [browser.doNotTrack, browser.msDoNotTrack, legacyWindow.doNotTrack]
        .some((signal) => signal === "1" || signal === "yes")) return "browser-blocked";
  if (storageWriteFailed) return "storage-blocked";
  try {
    return window.localStorage.getItem(optOutKey) === "1" ? "opted-out" : "enabled";
  } catch {
    return "storage-blocked";
  }
}

export function setWebsiteSessionOptOut(optOut: boolean) {
  try {
    if (optOut) window.localStorage.setItem(optOutKey, "1");
    else window.localStorage.removeItem(optOutKey);
  } catch {
    storageWriteFailed = true;
  }
  window.dispatchEvent(new Event(preferenceEvent));
}

export function subscribeWebsiteSessionPreference(notify: () => void) {
  window.addEventListener("storage", notify);
  window.addEventListener(preferenceEvent, notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener(preferenceEvent, notify);
  };
}

export function reportWebsiteNavigation() {
  if (readAnalyticsConsent() !== "granted" ||
      !siteOrigins.has(window.location.origin) ||
      websiteSessionPreference() !== "enabled") return false;
  void fetch("https://europe-west1-entsomonitor.cloudfunctions.net/website_sessions", {
    method: "POST",
    body: "consent=granted",
    mode: "cors",
    credentials: "omit",
    referrerPolicy: "no-referrer",
    redirect: "error",
    cache: "no-store",
    keepalive: true,
  }).catch(() => {});
  return true;
}
