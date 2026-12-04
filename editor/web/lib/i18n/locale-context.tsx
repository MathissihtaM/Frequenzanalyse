"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import {
  resolveInitialLocale,
  writeStoredLocale,
  writeUrlLocale,
} from "@/lib/i18n/detect-locale";
import { setClientLocale } from "@/lib/i18n/get-client-locale";
import { DEFAULT_UI_LOCALE } from "@/lib/design-tokens";
import {
  getMessagesForLocale,
  loadMessagesForLocale,
  preloadMessages,
  setActiveMessagesLocale,
  subscribeMessages,
  type Messages,
  type TranslationKey,
  type TranslationParams,
} from "@/lib/i18n/messages.generated";
import {
  toHtmlLang,
  type SupportedLocale,
} from "@/lib/i18n/locales";
import { interpolateMessage, lookupMessage } from "@/lib/i18n/translate";

export type TranslateFn = (key: TranslationKey, params?: TranslationParams) => string;

type LocaleContextValue = {
  locale: SupportedLocale;
  setLocale: (locale: SupportedLocale) => void;
  messages: Messages;
  t: TranslateFn;
};

const LocaleContext = createContext<LocaleContextValue | null>(null);

const FALLBACK_MESSAGES = getMessagesForLocale(DEFAULT_UI_LOCALE);

// Start downloading a saved/browser language while the English HTML hydrates.
if (typeof window !== "undefined") {
  const initial = resolveInitialLocale();
  if (initial !== DEFAULT_UI_LOCALE) {
    setActiveMessagesLocale(initial);
    void loadMessagesForLocale(initial).catch(() => {});
  }
}

const FALLBACK: LocaleContextValue = {
  locale: DEFAULT_UI_LOCALE,
  setLocale: () => {},
  messages: FALLBACK_MESSAGES,
  t: (key, params) =>
    interpolateMessage(lookupMessage(FALLBACK_MESSAGES, key) ?? key, params),
};

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<SupportedLocale>(DEFAULT_UI_LOCALE);
  const [hydrated, setHydrated] = useState(false);
  // Namespace parts of the selected language arrive after route chunks register them.
  const [messagesVersion, setMessagesVersion] = useState(0);
  const localeRequest = useRef({ version: 0 });
  const shownLocale = useRef<SupportedLocale>(DEFAULT_UI_LOCALE);

  useEffect(() => { shownLocale.current = locale; }, [locale]);
  useEffect(() => subscribeMessages(() => setMessagesVersion((version) => version + 1)), []);

  // Prefetched routes only register their namespaces; their parts in the shown
  // language load once a link is pressed, before the next route renders.
  useEffect(() => {
    if (locale === DEFAULT_UI_LOCALE) return;
    const onIntent = (event: Event) => {
      if (event instanceof KeyboardEvent && event.key !== "Enter") return;
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (link instanceof HTMLAnchorElement && link.origin === window.location.origin) preloadMessages();
    };
    document.addEventListener("pointerdown", onIntent, true);
    document.addEventListener("keydown", onIntent, true);
    window.addEventListener("popstate", preloadMessages);
    return () => {
      document.removeEventListener("pointerdown", onIntent, true);
      document.removeEventListener("keydown", onIntent, true);
      window.removeEventListener("popstate", preloadMessages);
    };
  }, [locale]);

  useEffect(() => {
    const initial = resolveInitialLocale();
    const selection = localeRequest.current;
    const request = ++selection.version;
    setActiveMessagesLocale(initial);
    let retry: ReturnType<typeof setTimeout> | undefined;
    const attempt = (retriesLeft: number) => loadMessagesForLocale(initial).then(() => {
      if (request !== selection.version) return;
      setLocaleState(initial);
      setClientLocale(initial);
      document.documentElement.lang = toHtmlLang(initial);
    }).catch(() => {
      // Keep the usable initial language if its saved replacement is offline; try once more.
      if (request !== selection.version) return;
      if (retriesLeft > 0) retry = setTimeout(() => { void attempt(retriesLeft - 1); }, 1500);
      else setActiveMessagesLocale(DEFAULT_UI_LOCALE);
    }).finally(() => {
      if (request === selection.version) setHydrated(true);
    });
    void attempt(1);
    return () => {
      selection.version++;
      clearTimeout(retry);
    };
  }, []);

  const setLocale = useCallback((next: SupportedLocale) => {
    const selection = localeRequest.current;
    const request = ++selection.version;
    setActiveMessagesLocale(next);
    void loadMessagesForLocale(next).then(() => {
      // A slower previous selection must never replace the latest choice.
      if (request !== selection.version) return;
      setLocaleState(next);
      setClientLocale(next);
      writeStoredLocale(next);
      writeUrlLocale(next);
      document.documentElement.lang = toHtmlLang(next);
    }).catch(() => {
      // Preserve the current language and saved preference; selecting again retries.
      if (request === selection.version) setActiveMessagesLocale(shownLocale.current);
    }).finally(() => {
      if (request === selection.version) setHydrated(true);
    });
  }, []);

  const messages = getMessagesForLocale(locale);

  const t = useCallback<TranslateFn>(
    (key, params) => {
      // English holds every namespace in use while a late part of another language downloads.
      const raw =
        lookupMessage(messages, key) ??
        lookupMessage(FALLBACK_MESSAGES, key) ??
        key;
      return interpolateMessage(raw, params);
    },
    // messagesVersion: parts merge into the same catalogue object.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [messages, messagesVersion],
  );

  const value = useMemo(
    () => ({ locale, setLocale, messages, t }),
    [locale, setLocale, messages, t],
  );

  if (!hydrated) {
    return <LocaleContext.Provider value={FALLBACK}>{children}</LocaleContext.Provider>;
  }

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale(): LocaleContextValue {
  const ctx = useContext(LocaleContext);
  return ctx ?? FALLBACK;
}

export function useTranslations(): TranslateFn {
  return useLocale().t;
}

export function useFormatLocale(): SupportedLocale {
  return useLocale().locale;
}
