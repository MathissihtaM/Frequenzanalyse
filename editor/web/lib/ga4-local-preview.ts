import { websiteSessionPreference } from "./website-sessions";

type PreviewState = { id: string; sent: boolean };
type PreviewWindow = Window & {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  __pmGa4LocalPreview?: PreviewState;
};

/** Explicit development-only experiment; a production build always returns false. */
export function isGa4LocalPreviewEnabled(): boolean {
  return typeof window !== "undefined" &&
    process.env.NODE_ENV === "development" &&
    process.env.NEXT_PUBLIC_GA4_COOKIELESS_LOCAL_TEST === "1" &&
    ["127.0.0.1", "localhost", "[::1]"].includes(window.location?.hostname);
}

/** One manual page_view per document, including under React StrictMode/HMR. */
export function startGa4LocalPreview(): boolean {
  if (!isGa4LocalPreviewEnabled()) return false;
  const previewWindow = window as PreviewWindow;
  const existing = previewWindow.__pmGa4LocalPreview;
  if (websiteSessionPreference() !== "enabled") {
    if (existing) Reflect.set(window, "ga-disable-" + existing.id, true);
    return false;
  }
  if (existing) {
    Reflect.set(window, "ga-disable-" + existing.id, false);
    return false;
  }
  const id = process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID || "";
  if (!/^G-[A-Z0-9]{6,20}$/.test(id) || previewWindow.gtag || previewWindow.dataLayer) return false;

  const state: PreviewState = { id, sent: false };
  previewWindow.__pmGa4LocalPreview = state;
  previewWindow.dataLayer = [];
  const gtag: (...args: unknown[]) => void = function () {
    // Preserve Google's documented IArguments command-queue format.
    // eslint-disable-next-line prefer-rest-params
    previewWindow.dataLayer!.push(arguments);
  };
  previewWindow.gtag = gtag;
  gtag("consent", "default", {
    analytics_storage: "denied", ad_storage: "denied",
    ad_user_data: "denied", ad_personalization: "denied",
  });
  gtag("set", "ads_data_redaction", true);
  gtag("set", "url_passthrough", false);
  gtag("js", new Date());
  // Only a coarse section of the local page; no query, fragment, map ID or user ID.
  const first = window.location.pathname.split("/")[1];
  const section = ["dashboard", "maps", "map", "statistics", "analytics", "privacy"].includes(first) ? first : "";
  const page = {
    page_location: window.location.origin + "/" + section,
    page_referrer: "", page_title: "PowerMonitor localhost test",
  };
  gtag("config", id, {
    ...page, send_page_view: false, allow_google_signals: false,
    allow_ad_personalization_signals: false, debug_mode: true,
  });
  const script = document.createElement("script");
  script.id = "pm-ga4-local-preview";
  script.async = true;
  script.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(id);
  script.referrerPolicy = "no-referrer";
  script.addEventListener("load", () => {
    if (websiteSessionPreference() !== "enabled") {
      Reflect.set(window, "ga-disable-" + id, true);
      return;
    }
    if (state.sent) return;
    state.sent = true;
    gtag("event", "page_view", { ...page, send_to: id, debug_mode: true, pm_local_test: 1 });
    script.dataset.status = "event-queued";
  });
  document.head.appendChild(script);
  return true;
}
