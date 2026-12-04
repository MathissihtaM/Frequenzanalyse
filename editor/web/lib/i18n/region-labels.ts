import { toBcp47, type SupportedLocale } from "@/lib/i18n/locales";

let regionCodesByName: Map<string, string> | undefined;

/** Registers and imported datasets use both German and English country names. */
export function localizeRegionName(raw: string, locale: SupportedLocale): string {
  const value = raw.trim();
  if (!value) return raw;
  const names = new Intl.DisplayNames([toBcp47(locale)], { type: "region", fallback: "none" });
  if (/^[A-Z]{2}$/.test(value)) return names.of(value) ?? raw;
  if (!regionCodesByName) {
    regionCodesByName = new Map();
    for (const sourceLocale of ["de", "en"]) {
      const sourceNames = new Intl.DisplayNames([sourceLocale], { type: "region", fallback: "none" });
      for (let first = 65; first <= 90; first++) {
        for (let second = 65; second <= 90; second++) {
          const code = String.fromCharCode(first, second);
          const name = sourceNames.of(code);
          if (name) regionCodesByName.set(name.toLocaleLowerCase(), code);
        }
      }
    }
  }
  const code = regionCodesByName.get(value.toLocaleLowerCase());
  return code ? names.of(code) ?? raw : raw;
}
