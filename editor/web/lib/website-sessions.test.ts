import assert from "node:assert/strict";
import test from "node:test";
import { SUPPORTED_LOCALES } from "./i18n/locales";
import { websiteSessionCopy } from "./legal/website-session-copy";
import { writeAnalyticsConsent } from "./analytics-consent";
import {
  reportWebsiteNavigation, setWebsiteSessionOptOut, websiteSessionPreference,
} from "./website-sessions";

test("navigation requires informed consent and respects local and browser objections", (t) => {
  const data = new Map<string, string>();
  const storage = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => { data.set(k, v); },
    removeItem: (k: string) => { data.delete(k); },
  };
  const browser = { globalPrivacyControl: false, doNotTrack: "0" };
  const location = { origin: "https://powermonitor.net" };
  const previous = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: Object.assign(new EventTarget(), { localStorage: storage, location, navigator: browser }),
  });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "window", previous);
    else Reflect.deleteProperty(globalThis, "window");
  });
  const send = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 204 }));
  assert.equal(reportWebsiteNavigation(), false);
  data.set("pm-analytics-consent-v1", "granted");
  assert.equal(reportWebsiteNavigation(), false);
  writeAnalyticsConsent("denied");
  assert.equal(reportWebsiteNavigation(), false);
  assert.equal(send.mock.callCount(), 0);
  writeAnalyticsConsent("granted");
  reportWebsiteNavigation();
  assert.deepEqual(send.mock.calls[0].arguments, [
    "https://europe-west1-entsomonitor.cloudfunctions.net/website_sessions",
    { method: "POST", body: "consent=granted", mode: "cors", credentials: "omit", referrerPolicy: "no-referrer",
      redirect: "error", cache: "no-store", keepalive: true },
  ]);
  assert.equal(data.size, 2);
  setWebsiteSessionOptOut(true);
  assert.equal(websiteSessionPreference(), "opted-out");
  reportWebsiteNavigation();
  setWebsiteSessionOptOut(false);
  browser.globalPrivacyControl = true;
  reportWebsiteNavigation();
  assert.equal(websiteSessionPreference(), "browser-blocked");
  browser.globalPrivacyControl = false;
  browser.doNotTrack = "1";
  reportWebsiteNavigation();
  browser.doNotTrack = "0";
  location.origin = "https://preview.example";
  reportWebsiteNavigation();
  assert.equal(send.mock.callCount(), 1);
  location.origin = "https://powermonitor.net";
  reportWebsiteNavigation();
  assert.equal(send.mock.callCount(), 2);
  writeAnalyticsConsent("denied");
  assert.equal(reportWebsiteNavigation(), false);
  assert.equal(send.mock.callCount(), 2);
  writeAnalyticsConsent("granted");
  t.mock.method(storage, "getItem", () => { throw new Error("Storage unavailable"); });
  assert.equal(websiteSessionPreference(), "storage-blocked");
  reportWebsiteNavigation();
  assert.equal(send.mock.callCount(), 2);
});

test("the public notice and opt-out are available for each supported language", () => {
  for (const locale of SUPPORTED_LOCALES) {
    const copy = websiteSessionCopy[locale];
    assert.match(copy.consentDescription, /PowerMonitor/);
    assert.match(copy.consentDescription, /Google Analytics/);
    assert.match(copy.request, /consent=granted/);
    assert.match(copy.request, /IPv4 \/24, IPv6 \/48/);
    assert.match(copy.estimate, /30/);
    assert.match(copy.estimate, /UTC/);
    assert.match(copy.signal, /GPC/);
    assert.ok(copy.optOut.length > 10);
    // The iOS app takes part in the Umami measurement; the notice names it in every language.
    assert.match(copy.umamiApp, /iOS/);
    assert.match(copy.umamiApp, /iPhone/);
    assert.match(copy.umamiApp, /PowerMonitor/);
  }
});
