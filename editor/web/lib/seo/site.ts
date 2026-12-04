/** Zentrale SEO-/Brand-Konstanten für PowerMonitor. */

import { getMessagesForLocale } from "@/lib/i18n/messages.generated";
import { lookupMessage } from "@/lib/i18n/translate";

// Tagline and description are shared core keys; the rest of the SEO copy stays per route.
const english = getMessagesForLocale("en");

export const SITE_NAME = "PowerMonitor";

export const SITE_TAGLINE = lookupMessage(english, "seo.tagline") ?? "";

export const SITE_DESCRIPTION = lookupMessage(english, "seo.description") ?? "";

export const SITE_KEYWORDS = [
  "electricity markets",
  "electricity prices",
  "day-ahead prices",
  "electricity generation",
  "renewable energy",
  "world electricity map",
  "power grid map",
  "power plants",
  "cross-border electricity flows",
  "European bidding zones",
  "ENTSO-E",
  "OpenStreetMap",
  "energy data dashboard",
  "PowerMonitor",
] as const;

/** Produktions-URL (Custom Domain); lokal per NEXT_PUBLIC_SITE_URL überschreibbar. */
export const SITE_URL =
  (typeof process !== "undefined" && process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "")) ||
  "https://powermonitor.net";

export const SITE_LOCALE = "en_GB";

export const SITE_OG_IMAGE_PATH = "/branding/share-v2/default.png";

export const TWITTER_HANDLE = undefined;

export const SITE_AUTHOR = {
  name: SITE_NAME,
  url: SITE_URL,
} as const;

/** Alternativer/Domain-Name der Marke (für Organization-JSON-LD, Brand-Matching). */
export const SITE_ALTERNATE_NAME = "powermonitor.net";

/** Verifizierte Social-Profile der Marke (@powermonitornet) — für `sameAs` im Organization-JSON-LD. */
export const SITE_SAME_AS = [
  "https://www.instagram.com/powermonitornet/",
  "https://www.threads.net/@powermonitornet",
  "https://bsky.app/profile/powermonitor.bsky.social",
] as const;

export function absoluteUrl(path: string): string {
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${SITE_URL}${normalized}`;
}

export function formatPageTitle(title: string): string {
  if (title === SITE_NAME || title.startsWith(`${SITE_NAME} —`)) return title;
  return `${title} | ${SITE_NAME}`;
}
