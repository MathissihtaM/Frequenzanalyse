import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

import {
  applyAnalyticsConsent, getStoredUtmParams, setAnalyticsUserProperty, storeUtmParams, syncAnalyticsPreference,
  trackEvent, trackPageView,
} from "./analytics";
import { writeAnalyticsConsent } from "./analytics-consent";

const id = "G-UNITTEST01";
const origin = "https://powermonitor.net";
const detail = { name: "favorite_save_intent", params: { stat_path: "/statistics/PRIVATE_VALUE" } } as const;
const originalId = process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID;
const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
const originalDocument = Object.getOwnPropertyDescriptor(globalThis, "document");

afterEach(() => {
  if (originalId === undefined) delete process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID;
  else process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID = originalId;
  if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
  else Reflect.deleteProperty(globalThis, "window");
  if (originalDocument) Object.defineProperty(globalThis, "document", originalDocument);
  else Reflect.deleteProperty(globalThis, "document");
});

function browser() {
  const stored = new Map<string, string>();
  const scripts: EventTarget[] = [];
  const dataLayer: Array<ArrayLike<unknown>> = [];
  const fakeWindow = {
    location: new URL(origin + "/maps/PRIVATE_ID?token=PRIVATE_QUERY#PRIVATE_FRAGMENT"),
    navigator: { doNotTrack: "0", globalPrivacyControl: false },
    localStorage: {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => stored.set(key, value),
    },
    dataLayer,
  };
  Object.defineProperty(globalThis, "window", { configurable: true, value: fakeWindow });
  Object.defineProperty(globalThis, "document", { configurable: true, value: {
    createElement(name: string) {
      assert.equal(name, "script");
      return new EventTarget();
    },
    head: { appendChild: (script: EventTarget) => scripts.push(script) },
  } });
  process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID = id;
  const commands = () => dataLayer.map(args => Array.from(args));
  const events = () => commands().filter(args => args[0] === "event");
  return { stored, scripts, navigator: fakeWindow.navigator, commands, events,
    load: () => { assert.equal(scripts.length, 1); scripts[0].dispatchEvent(new Event("load")); } };
}

const denied = {
  analytics_storage: "denied", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied",
};

test("SSR and missing web measurement ID never initialise a tag", async () => {
  Reflect.deleteProperty(globalThis, "window");
  Reflect.deleteProperty(globalThis, "document");
  await trackPageView("/dashboard");
  await trackEvent(detail);
  await setAnalyticsUserProperty("logged_in", "true");
  await applyAnalyticsConsent("granted");
  const b = browser();
  delete process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID;
  await trackPageView("/dashboard");
  assert.deepEqual(b.scripts, []);
  assert.deepEqual(b.commands(), []);
});

for (const choice of ["unset", "denied"] as const) {
  test(`${choice}: denied precedes config and only a coarse page view is queued`, async () => {
    const b = browser();
    if (choice === "denied") writeAnalyticsConsent(choice);
    await trackEvent(detail);
    await setAnalyticsUserProperty("logged_in", "PRIVATE_VALUE");
    assert.deepEqual(b.scripts, []);
    const pending = trackPageView("/maps/PRIVATE_ID?token=PRIVATE_QUERY#PRIVATE_FRAGMENT");
    assert.deepEqual(b.commands()[0], ["consent", "default", denied]);
    assert.ok(b.commands().some(c => c[0] === "config" && c[1] === id &&
      (c[2] as Record<string, unknown>).send_page_view === false));
    assert.deepEqual(b.events(), []);
    b.load();
    await pending;
    assert.deepEqual(b.events(), [["event", "page_view", {
      page_location: origin + "/maps", page_path: "/maps", page_title: "PowerMonitor · maps",
      page_referrer: "", send_to: id,
    }]]);
    assert.doesNotMatch(JSON.stringify(b.commands()), /PRIVATE_|"client_id"|"firebase_id"|"session_id"/);
    assert.ok(!b.commands().some(c => c[0] === "set" && c[1] === "user_properties"));
  });
}

test("granted detail is allowed, revocation precedes next page and never replays the page", async () => {
  const b = browser();
  writeAnalyticsConsent("granted");
  const first = trackPageView("/dashboard");
  assert.deepEqual(b.commands().slice(0, 2), [
    ["consent", "default", denied], ["consent", "update", { ...denied, analytics_storage: "granted" }],
  ]);
  b.load();
  await first;
  await trackEvent(detail);
  await setAnalyticsUserProperty("logged_in", "true");
  assert.ok(b.commands().some(c => c[0] === "set" && c[1] === "user_properties" &&
    (c[2] as Record<string, unknown>).logged_in === "true"));
  writeAnalyticsConsent("denied");
  await applyAnalyticsConsent("denied");
  const revokedIndex = b.commands().findIndex(c => c[0] === "consent" && c[1] === "update" &&
    (c[2] as Record<string, unknown>).analytics_storage === "denied");
  assert.ok(revokedIndex >= 0);
  assert.ok(b.commands().slice(revokedIndex + 1).some(c => c[0] === "set" && c[1] === "user_properties" &&
    (c[2] as Record<string, unknown>).logged_in === null), "Revocation explicitly clears previously set properties");
  await trackPageView("/dashboard");
  await trackPageView("/map");
  await trackEvent(detail);
  await setAnalyticsUserProperty("logged_in", "PRIVATE_VALUE");
  assert.deepEqual(b.events().map(c => c[1]), ["page_view", "favorite_save_intent", "page_view"]);
  assert.deepEqual(b.commands().slice(revokedIndex + 1).filter(c => c[0] === "event").map(c => c[1]), ["page_view"]);
  assert.ok(!JSON.stringify(b.commands().slice(revokedIndex + 1)).includes("PRIVATE_VALUE"));
});

test("pending grant-only events are discarded if consent is withdrawn before script load", async () => {
  const b = browser();
  writeAnalyticsConsent("granted");
  const pending = [trackEvent(detail), setAnalyticsUserProperty("logged_in", "PRIVATE_VALUE")];
  writeAnalyticsConsent("denied");
  await applyAnalyticsConsent("denied");
  b.load();
  await Promise.all(pending);
  assert.deepEqual(b.events(), []);
  assert.ok(!JSON.stringify(b.commands()).includes("PRIVATE_VALUE"));
});

test("StrictMode duplicates are suppressed but returning to a page is counted", async () => {
  const b = browser();
  const pending = ["/map", "/map", "/dashboard", "/map", "/map"].map(trackPageView);
  b.load();
  await Promise.all(pending);
  assert.deepEqual(b.events().map(c => (c[2] as { page_path: string }).page_path),
    ["/map", "/dashboard", "/map"]);
});

for (const signal of ["GPC", "DNT", "site opt-out"] as const) {
  test(`${signal} suppresses script and event even with Analytics consent`, async () => {
    const b = browser();
    if (signal === "GPC") b.navigator.globalPrivacyControl = true;
    else if (signal === "DNT") b.navigator.doNotTrack = "1";
    else b.stored.set("pm-website-session-opt-out", "1");
    writeAnalyticsConsent("granted");
    await applyAnalyticsConsent("granted");
    await trackPageView("/map");
    await trackEvent(detail);
    assert.deepEqual(b.scripts, []);
    assert.deepEqual(b.commands(), []);
  });
}

test("opt-out while loading disables the existing tag and drops queued events", async () => {
  const b = browser();
  writeAnalyticsConsent("granted");
  const pending = [trackPageView("/map"), trackEvent(detail), setAnalyticsUserProperty("logged_in", "PRIVATE_VALUE")];
  b.stored.set("pm-website-session-opt-out", "1");
  syncAnalyticsPreference();
  assert.equal(Reflect.get(window, "ga-disable-" + id), true);
  b.load();
  await Promise.all(pending);
  assert.deepEqual(b.events(), []);
  assert.ok(!JSON.stringify(b.commands()).includes("PRIVATE_VALUE"));
});

test("after a loading-time opt-out the same page can be counted once when re-enabled", async () => {
  const b = browser();
  const first = trackPageView("/map");
  b.stored.set("pm-website-session-opt-out", "1");
  syncAnalyticsPreference();
  b.load();
  await first;
  assert.deepEqual(b.events(), []);

  b.stored.delete("pm-website-session-opt-out");
  syncAnalyticsPreference();
  await Promise.all([trackPageView("/map"), trackPageView("/map")]);
  assert.equal(Reflect.get(window, "ga-disable-" + id), false);
  assert.equal(b.scripts.length, 1);
  assert.deepEqual(b.events().map(c => [c[1], (c[2] as { page_path: string }).page_path]), [["page_view", "/map"]]);
});

test("UTM storage is never read or written without both consent and enabled measurement", t => {
  const b = browser();
  const original = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "sessionStorage", original);
    else Reflect.deleteProperty(globalThis, "sessionStorage");
  });
  const values = new Map<string, string>();
  const reads = t.mock.fn((key: string) => values.get(key) ?? null);
  const writes = t.mock.fn((key: string, value: string) => values.set(key, value));
  Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: { getItem: reads, setItem: writes } });
  const campaign = { utm_campaign: "test-campaign" };
  const assertBlocked = () => {
    const before = [reads.mock.callCount(), writes.mock.callCount()];
    storeUtmParams(campaign);
    assert.deepEqual(getStoredUtmParams(), {});
    assert.deepEqual([reads.mock.callCount(), writes.mock.callCount()], before);
  };
  assertBlocked();
  writeAnalyticsConsent("granted");
  storeUtmParams(campaign);
  assert.deepEqual(getStoredUtmParams(), campaign);
  assert.equal(writes.mock.callCount(), 1);
  assert.equal(reads.mock.callCount(), 1);
  b.stored.set("pm-website-session-opt-out", "1");
  assertBlocked();
  b.stored.delete("pm-website-session-opt-out");
  writeAnalyticsConsent("denied");
  assertBlocked();
});
