import assert from "node:assert/strict";
import test from "node:test";
import { isGa4LocalPreviewEnabled, startGa4LocalPreview } from "./ga4-local-preview";

test("local preview cannot bypass production or non-loopback consent gates", t => {
  const keys = ["NODE_ENV", "NEXT_PUBLIC_GA4_COOKIELESS_LOCAL_TEST", "NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID"];
  const original = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  const descriptors = Object.fromEntries(["window", "document"].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  t.after(() => {
    for (const key of keys) {
      if (original[key] === undefined) delete process.env[key];
      else process.env[key] = original[key];
    }
    for (const key of ["window", "document"]) {
      if (descriptors[key]) Object.defineProperty(globalThis, key, descriptors[key]!);
      else Reflect.deleteProperty(globalThis, key);
    }
  });
  const stored = new Map([["pm-analytics-consent-v2", "denied"]]);
  const scripts: { listeners: Map<string, () => void>; src?: string }[] = [];
  const navigator = { globalPrivacyControl: false, doNotTrack: "0" };
  const location = new URL("http://127.0.0.1:3317/dashboard?gclid=must-not-leak#private");
  const previewWindow = { location, navigator, localStorage: { getItem: (key: string) => stored.get(key) ?? null } };
  const document = {
    createElement: () => {
      const script = { dataset: {} as Record<string, string>, listeners: new Map<string, () => void>(), addEventListener(name: string, callback: () => void) { this.listeners.set(name, callback); } };
      return script;
    },
    head: { appendChild: (script: typeof scripts[number]) => { scripts.push(script); } },
  };
  Object.defineProperty(globalThis, "window", { configurable: true, value: previewWindow });
  Object.defineProperty(globalThis, "document", { configurable: true, value: document });
  process.env.NEXT_PUBLIC_GA4_COOKIELESS_LOCAL_TEST = "1";
  process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID = "G-LOCALTEST01";
  Object.assign(process.env, { NODE_ENV: "production" });
  assert.equal(isGa4LocalPreviewEnabled(), false);
  assert.equal(startGa4LocalPreview(), false);
  Object.assign(process.env, { NODE_ENV: "development" });
  location.hostname = "powermonitor.net";
  assert.equal(startGa4LocalPreview(), false);
  location.hostname = "127.0.0.1";
  process.env.NEXT_PUBLIC_GA4_COOKIELESS_LOCAL_TEST = "0";
  assert.equal(startGa4LocalPreview(), false);
  process.env.NEXT_PUBLIC_GA4_COOKIELESS_LOCAL_TEST = "1";
  navigator.globalPrivacyControl = true;
  assert.equal(startGa4LocalPreview(), false);
  navigator.globalPrivacyControl = false;
  navigator.doNotTrack = "1";
  assert.equal(startGa4LocalPreview(), false);
  navigator.doNotTrack = "0";
  stored.set("pm-website-session-opt-out", "1");
  assert.equal(startGa4LocalPreview(), false);
  stored.delete("pm-website-session-opt-out");
  assert.equal(scripts.length, 0);
  assert.equal(startGa4LocalPreview(), true);
  assert.equal(startGa4LocalPreview(), false, "StrictMode/HMR does not initialize another tag");
  assert.equal(scripts.length, 1);
  const layer = (previewWindow as typeof previewWindow & { dataLayer: unknown[][] }).dataLayer;
  assert.deepEqual(Array.from(layer[0]), ["consent", "default", {
    analytics_storage: "denied", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied",
  }]);
  scripts[0].listeners.get("load")!();
  scripts[0].listeners.get("load")!();
  const events = layer.filter(args => args[0] === "event");
  assert.equal(events.length, 1);
  assert.equal(events[0][1], "page_view");
  assert.equal((events[0][2] as { page_location: string }).page_location, "http://127.0.0.1:3317/dashboard");
  assert(!JSON.stringify(events).includes("must-not-leak"));
  assert.equal(stored.get("pm-analytics-consent-v2"), "denied");
});
