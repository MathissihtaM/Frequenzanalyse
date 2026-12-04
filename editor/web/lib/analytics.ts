import { readAnalyticsConsent, type AnalyticsConsent } from "@/lib/analytics-consent";
import { websiteSessionPreference } from "./website-sessions";

// ─── Singleton ───────────────────────────────────────────────────────────────

type GoogleTag = (...args: unknown[]) => void;
type AnalyticsState = {
  id: string;
  gtag: GoogleTag;
  consent: AnalyticsConsent;
  ready: Promise<boolean>;
  userPropertyKeys: Set<string>;
  lastPagePath?: string;
};
type AnalyticsWindow = Window & {
  dataLayer?: unknown[];
  gtag?: GoogleTag;
  __pmGoogleAnalytics?: AnalyticsState;
};

function consentSettings(consent: AnalyticsConsent) {
  return {
    analytics_storage: consent,
    ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied",
  };
}

/** Coarse public section only: never transmit a query, fragment or saved-map ID. */
function pageParameters(path: string) {
  const section = path.split(/[/?#]/)[1] || "";
  const publicSection = ["dashboard", "map", "maps", "statistics", "analytics", "privacy", "impressum", "pmforecast", "europe-flows", "ref"].includes(section) ? section : "";
  return {
    page_location: window.location.origin + "/" + publicSection,
    page_path: "/" + publicSection,
    page_title: "PowerMonitor" + (publicSection ? " · " + publicSection : ""),
    page_referrer: "",
  };
}

/** One Google tag for the Firebase-linked GA4 web stream; no second SDK/FID. */
function getAnalyticsTag(consent = readAnalyticsConsent()): AnalyticsState | null {
  if (typeof window === "undefined") return null;
  if ((document as Document & { prerendering?: boolean }).prerendering) return null;
  const browser = window as AnalyticsWindow;
  const existing = browser.__pmGoogleAnalytics;
  if (websiteSessionPreference() !== "enabled") {
    if (existing) Reflect.set(window, "ga-disable-" + existing.id, true);
    return null;
  }
  const choice = consent === "granted" ? "granted" : "denied";
  if (existing) {
    Reflect.set(window, "ga-disable-" + existing.id, false);
    if (existing.consent !== choice) {
      // Update before any subsequent event; never replay pre-consent events.
      existing.gtag("consent", "update", consentSettings(choice));
      if (choice === "denied") {
        existing.gtag("set", "user_properties", Object.fromEntries(
          [...existing.userPropertyKeys].map((key) => [key, null]),
        ));
        existing.userPropertyKeys.clear();
      }
      existing.consent = choice;
    }
    return existing;
  }
  const id = process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID || "";
  if (!/^G-[A-Z0-9]{6,20}$/.test(id)) return null;
  browser.dataLayer ??= [];
  const gtag: GoogleTag = browser.gtag ?? function () {
    // Google's queue uses IArguments, including when the tag loads asynchronously.
    // eslint-disable-next-line prefer-rest-params
    browser.dataLayer!.push(arguments);
  };
  browser.gtag = gtag;
  Reflect.set(window, "ga-disable-" + id, false);
  gtag("consent", "default", consentSettings("denied"));
  if (choice === "granted") gtag("consent", "update", consentSettings(choice));
  gtag("set", "ads_data_redaction", true);
  gtag("set", "url_passthrough", false);
  gtag("js", new Date());
  gtag("config", id, {
    ...pageParameters(window.location.pathname),
    send_page_view: false,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    ignore_referrer: true,
    user_id: null,
  });
  let loaded!: (ok: boolean) => void;
  const ready = new Promise<boolean>((resolve) => { loaded = resolve; });
  const state: AnalyticsState = { id, gtag, consent: choice, ready, userPropertyKeys: new Set() };
  browser.__pmGoogleAnalytics = state;
  const script = document.createElement("script");
  script.id = "pm-google-analytics";
  script.async = true;
  script.referrerPolicy = "no-referrer";
  script.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(id);
  script.addEventListener("load", () => { loaded(true); });
  script.addEventListener("error", () => { loaded(false); });
  document.head.appendChild(script);
  return state;
}

/** Advanced Consent Mode: denied keeps storage denied, rather than disabling pings. */
export async function applyAnalyticsConsent(consent: AnalyticsConsent): Promise<void> {
  getAnalyticsTag(consent);
}

/** Applies browser/global opt-outs, also while the Google script is loading. */
export function syncAnalyticsPreference(): void {
  getAnalyticsTag();
}

// ─── UTM / Attribution ───────────────────────────────────────────────────────

const UTM_KEYS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
] as const;

export type UtmKey = (typeof UTM_KEYS)[number];
export type UtmParams = Partial<Record<UtmKey, string>>;

const SESSION_KEY = "pm_utm";

/** Liest UTM-Parameter aus der aktuellen URL. */
export function captureUtmParams(): UtmParams {
  const params = new URLSearchParams(window.location.search);
  const utm: UtmParams = {};
  for (const key of UTM_KEYS) {
    const val = params.get(key);
    if (val) utm[key] = val;
  }
  return utm;
}

/** Speichert UTM-Parameter in der Session (überleben SPA-Navigation). */
export function storeUtmParams(utm: UtmParams): void {
  if (readAnalyticsConsent() !== "granted" || websiteSessionPreference() !== "enabled") return;
  if (Object.keys(utm).length === 0) return;
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(utm));
  } catch {
    /* ignore */
  }
}

/** Liest gespeicherte UTM-Parameter aus der Session. */
export function getStoredUtmParams(): UtmParams {
  if (readAnalyticsConsent() !== "granted" || websiteSessionPreference() !== "enabled") return {};
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as UtmParams) : {};
  } catch {
    return {};
  }
}

// ─── Event-Typen ─────────────────────────────────────────────────────────────

export type AnalyticsEvent =
  // Statistiken
  | { name: "statistics_page_view"; params: { stat_path: string; stat_section?: string } }
  // Karte
  | { name: "thematic_map_viewed"; params: { map_kind: "template" | "builtin" | "user"; template_slug?: string } }
  // Analytics-Explorer
  | { name: "analytics_explorer_opened"; params: { entry_source: "direct" | "preset" | "saved" | "shared" | "stat_import" | "draft" } }
  | { name: "exploration_saved"; params?: { is_update?: boolean; series_count?: number; plot_mode?: string } }
  | { name: "explorer_series_added"; params?: Record<string, never> }
  | { name: "explorer_exported"; params: { format: "csv" | "png"; plot_mode: string } }
  // Account
  | { name: "auth_login"; params: { method: "email" | "google" } }
  | { name: "auth_signup"; params: { method: "email" | "google" } }
  | { name: "auth_logout"; params?: Record<string, never> }
  // Favoriten
  | { name: "favorite_save_intent"; params: { stat_path: string; stat_section?: string } }
  | { name: "favorite_added"; params: { stat_path: string; stat_section?: string } }
  | { name: "favorite_removed"; params: { stat_path: string; stat_section?: string } }
  // Ref / Attribution
  | { name: "ref_landing"; params: UtmParams & { ref_page?: string } }
  // Sharing
  | { name: "share_link_copied"; params: { share_type: "analytics"; series_count: number; plot_mode: string } }
  // Dashboard
  | { name: "dashboard_widget_added"; params?: { widget_type?: string } };

// ─── trackEvent ──────────────────────────────────────────────────────────────

/** Sendet ein typisiertes Custom-Event an Firebase Analytics. */
export async function trackEvent(event: AnalyticsEvent): Promise<void> {
  if (readAnalyticsConsent() !== "granted") return;
  if (websiteSessionPreference() === "enabled") {
    const productNames: Record<string, string> = {
      explorer_series_added: "analysis_started", exploration_saved: "analysis_saved",
      explorer_exported: "chart_exported", share_link_copied: "analysis_shared",
      favorite_added: "favorite_saved", thematic_map_viewed: "map_opened",
    };
    const report = Reflect.get(window, "__pmProductEvent");
    // Only a fixed event name crosses to our collector; never parameters, IDs or URLs.
    if (productNames[event.name] && typeof report === "function") report(productNames[event.name]);
  }
  const analytics = getAnalyticsTag();
  if (!analytics || !(await analytics.ready)) return;
  if (readAnalyticsConsent() !== "granted" || websiteSessionPreference() !== "enabled") return;
  analytics.gtag("event", event.name, { ...event.params, send_to: analytics.id });
}

// ─── trackPageView ───────────────────────────────────────────────────────────

/** Trackt einen manuellen Page-View (SPA-Navigation nach der ersten Seite). */
export async function trackPageView(path: string): Promise<void> {
  const analytics = getAnalyticsTag();
  if (!analytics || analytics.lastPagePath === path) return;
  analytics.lastPagePath = path;
  if (!(await analytics.ready) || websiteSessionPreference() !== "enabled") {
    if (analytics.lastPagePath === path) delete analytics.lastPagePath;
    return;
  }
  // Re-read the choice after loading: a late denial must precede this event.
  if (!getAnalyticsTag()) return;
  analytics.gtag("set", pageParameters(path));
  analytics.gtag("event", "page_view", { ...pageParameters(path), send_to: analytics.id });
}

// ─── setUserProperties ───────────────────────────────────────────────────────

/** Setzt User-Properties (z. B. logged_in). */
export async function setAnalyticsUserProperty(
  key: string,
  value: string | null,
): Promise<void> {
  if (readAnalyticsConsent() !== "granted") return;
  const analytics = getAnalyticsTag();
  if (!analytics || !(await analytics.ready)) return;
  if (readAnalyticsConsent() !== "granted" || websiteSessionPreference() !== "enabled") return;
  analytics.userPropertyKeys.add(key);
  analytics.gtag("set", "user_properties", { [key]: value });
}

