import assert from "node:assert/strict";
import { test } from "node:test";
import { readUrlLocale, resolveInitialLocale, writeUrlLocale } from "./detect-locale";
import { SUPPORTED_LOCALES } from "./locales";

function withBrowser(
  options: { href?: string; stored?: string | null; languages?: string[]; blockedStorage?: boolean },
  check: (url: URL, history: { state: object; writes: number }) => void,
) {
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  const url = new URL(options.href ?? "https://powermonitor.net/map");
  const history = { state: { __NA: true, tree: ["map"] }, writes: 0 };
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      location: url,
      localStorage: {
        getItem: () => {
          if (options.blockedStorage) throw new Error("Storage blocked");
          return options.stored ?? null;
        },
      },
      history: {
        state: history.state,
        replaceState: (state: object, _unused: string, next: URL) => {
          assert.equal(state, history.state);
          url.href = next.href;
          history.writes += 1;
        },
      },
    },
  });
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: { languages: options.languages ?? ["de-DE"], language: options.languages === undefined ? "de-DE" : options.languages[0] ?? "" },
  });
  try {
    check(url, history);
  } finally {
    if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
    else Reflect.deleteProperty(globalThis, "window");
    if (originalNavigator) Object.defineProperty(globalThis, "navigator", originalNavigator);
    else Reflect.deleteProperty(globalThis, "navigator");
  }
}

test("language URLs accept registered locales and ignore unsupported values", () => {
  for (const locale of SUPPORTED_LOCALES) assert.equal(readUrlLocale(`?utm_source=ads&lang=${locale}`), locale);
  for (const value of ["", "en-GB", "toString", "constructor", "__proto__", "xx"]) {
    assert.equal(readUrlLocale(`?lang=${value}`), null);
  }
  assert.equal(readUrlLocale("?utm_source=ads"), null);
  assert.equal(readUrlLocale("?lang=%65n"), "en");
});

test("explicit landing language wins over saved and browser preferences", () => {
  withBrowser({ href: "https://powermonitor.net/map?lang=en", stored: "de", languages: ["fr-FR"] }, () => {
    assert.equal(resolveInitialLocale(), "en");
  });
  withBrowser({ href: "https://powermonitor.net/map?lang=de", stored: "en", languages: ["fr-FR"] }, () => {
    assert.equal(resolveInitialLocale(), "de");
  });
});

test("missing or invalid URL language preserves saved choice and browser fallback", () => {
  for (const search of ["", "?lang=xx"]) {
    withBrowser({ href: `https://powermonitor.net/map${search}`, stored: "en", languages: ["de-DE"] }, () => {
      assert.equal(resolveInitialLocale(), "en");
    });
  }
  withBrowser({ stored: "xx", languages: ["sv-SE", "nl-NL"] }, () => assert.equal(resolveInitialLocale(), "nl"));
  withBrowser({ blockedStorage: true, languages: ["fr-FR"] }, () => assert.equal(resolveInitialLocale(), "fr"));
  withBrowser({ languages: ["ja-JP"] }, () => assert.equal(resolveInitialLocale(), "en"));
  withBrowser({ languages: [] }, () => assert.equal(resolveInitialLocale(), "en"));
  withBrowser({ stored: "de", languages: ["en-GB"] }, () => assert.equal(resolveInitialLocale(), "de"));
  withBrowser({ languages: ["de-DE"] }, () => assert.equal(resolveInitialLocale(), "de"));
  assert.equal(resolveInitialLocale(), "en");
});

test("manual language choice keeps an explicit URL reloadable and preserves map and campaign parameters", () => {
  withBrowser({ href: "https://powermonitor.net/map?lang=en&lat=50&lng=6&utm_campaign=world-grid#plant-123" }, (url, history) => {
    writeUrlLocale("de");
    assert.equal(url.searchParams.get("lang"), "de");
    assert.equal(url.searchParams.get("lat"), "50");
    assert.equal(url.searchParams.get("lng"), "6");
    assert.equal(url.searchParams.get("utm_campaign"), "world-grid");
    assert.equal(url.hash, "#plant-123");
    assert.equal(history.writes, 1);
  });
  withBrowser({}, (url, history) => {
    writeUrlLocale("en");
    assert.equal(url.search, "");
    assert.equal(history.writes, 0);
  });
});
