import { initializeAppCheck, ReCaptchaEnterpriseProvider, type AppCheck } from "firebase/app-check";
import { getFunctions, httpsCallable } from "firebase/functions";

import { getFirebaseApp } from "@/lib/firebase";

export type FeedbackCategory = "bug" | "idea" | "other";

const SECTIONS = new Set([
  "dashboard", "map", "maps", "statistics", "analytics", "account",
  "forecast", "forecasts", "morgen", "europe-flows",
]);

let appCheck: AppCheck | null = null;
// reCAPTCHA Enterprise site keys are public; this key is restricted to powermonitor.net.
const DEFAULT_APP_CHECK_SITE_KEY = "6LfEKz0uAAAAAKu_zjfWZ78C2HOdOIqripSXu27h";

export function feedbackSection(pathname: string): string {
  const section = pathname.split("/")[1] || "other";
  return SECTIONS.has(section) ? section : "other";
}

export async function sendWebFeedback(data: {
  category: FeedbackCategory;
  text: string;
  contactEmail: string;
  language: string;
  section: string;
  website: string;
}): Promise<void> {
  const app = getFirebaseApp();
  const key = process.env.NEXT_PUBLIC_FIREBASE_APPCHECK_SITE_KEY || DEFAULT_APP_CHECK_SITE_KEY;
  if (!app || !key) throw new Error("feedback-unavailable");
  appCheck ??= initializeAppCheck(app, {
    provider: new ReCaptchaEnterpriseProvider(key),
    isTokenAutoRefreshEnabled: true,
  });
  const send = httpsCallable(getFunctions(app, "europe-west1"), "submit_web_feedback");
  await send(data);
}
