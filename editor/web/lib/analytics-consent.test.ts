import assert from "node:assert/strict";
import test from "node:test";

import {
  ANALYTICS_CONSENT_STORAGE_KEY,
  ANALYTICS_SETTINGS_EVENT,
  openAnalyticsSettings,
  readAnalyticsConsent,
  writeAnalyticsConsent,
} from "./analytics-consent.ts";

function installWindowMock() {
  const storage = new Map<string, string>();
  const listeners = new Map<string, Set<EventListener>>();

  globalThis.window = {
    localStorage: {
      getItem: (key: string) => (storage.has(key) ? storage.get(key)! : null),
      setItem: (key: string, value: string) => {
        storage.set(key, value);
      },
      removeItem: (key: string) => {
        storage.delete(key);
      },
      clear: () => {
        storage.clear();
      },
      key: () => null,
      length: 0,
    },
    addEventListener: (type: string, listener: EventListener) => {
      const set = listeners.get(type) ?? new Set();
      set.add(listener);
      listeners.set(type, set);
    },
    removeEventListener: (type: string, listener: EventListener) => {
      listeners.get(type)?.delete(listener);
    },
    dispatchEvent: (event: Event) => {
      listeners.get(event.type)?.forEach((listener) => listener(event));
      return true;
    },
  } as unknown as Window & typeof globalThis;

  return storage;
}

test("readAnalyticsConsent returns null when unset", () => {
  installWindowMock();
  assert.equal(readAnalyticsConsent(), null);
});

test("writeAnalyticsConsent persists granted and denied values", () => {
  const storage = installWindowMock();

  writeAnalyticsConsent("granted");
  assert.equal(storage.get(ANALYTICS_CONSENT_STORAGE_KEY), "granted");
  assert.equal(readAnalyticsConsent(), "granted");

  writeAnalyticsConsent("denied");
  assert.equal(storage.get(ANALYTICS_CONSENT_STORAGE_KEY), "denied");
  assert.equal(readAnalyticsConsent(), "denied");
});

test("readAnalyticsConsent ignores invalid stored values", () => {
  const storage = installWindowMock();
  storage.set(ANALYTICS_CONSENT_STORAGE_KEY, "maybe");
  assert.equal(readAnalyticsConsent(), null);
});

test("old Firebase-only grants require a new choice and old refusals carry forward", () => {
  const storage = installWindowMock();
  storage.set("pm-analytics-consent-v1", "granted");
  assert.equal(readAnalyticsConsent(), null);
  storage.set("pm-analytics-consent-v1", "denied");
  assert.equal(readAnalyticsConsent(), "denied");
  writeAnalyticsConsent("granted");
  assert.equal(readAnalyticsConsent(), "granted");
});

test("openAnalyticsSettings dispatches analytics settings event", () => {
  installWindowMock();
  let fired = false;
  window.addEventListener(ANALYTICS_SETTINGS_EVENT, () => {
    fired = true;
  });
  openAnalyticsSettings();
  assert.equal(fired, true);
});
