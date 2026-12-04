import type { StatisticsNavItem } from "@/lib/statistics-sidebar-nav";
import type { SupportedLocale } from "@/lib/i18n/locales";
import { DEFAULT_ZONE, formatZoneCode } from "@/lib/zone-labels";
import {
  navLabelByHref,
  translateNavLabel,
} from "@/lib/i18n/nav-labels.generated";
import { localizedSectionFromMessages } from "@/lib/i18n/statistics-sections";

export function translateStatisticsNavItem(
  item: StatisticsNavItem,
  locale: SupportedLocale,
): StatisticsNavItem {
  const label = item.href
    ? navLabelByHref(item.href, locale, item.label)
    : translateNavLabel(item.label, locale);
  const children = item.children?.map((c) => translateStatisticsNavItem(c, locale));
  return children ? { ...item, label, children } : { ...item, label };
}

export function translateStatisticsNavRoot(
  root: StatisticsNavItem,
  locale: SupportedLocale,
): StatisticsNavItem {
  return translateStatisticsNavItem(root, locale);
}

export function localizedSectionLabel(
  sectionId: string,
  deLabel: string,
  locale: SupportedLocale,
): string {
  const fromMessages = localizedSectionFromMessages(sectionId, locale).label;
  if (fromMessages && fromMessages !== sectionId) return fromMessages;
  return translateNavLabel(deLabel, locale);
}

export function localizedSectionHint(
  sectionId: string,
  locale: SupportedLocale,
): string {
  const fromMessages = localizedSectionFromMessages(sectionId, locale).hint;
  return fromMessages;
}

export function localizedPageTitle(
  href: string,
  fallbackTitle: string,
  locale: SupportedLocale,
  zone?: string,
): string {
  const base = navLabelByHref(href, locale, fallbackTitle);
  if (!zone || zone === DEFAULT_ZONE) return base;
  const code = formatZoneCode(zone, locale);
  if (base.includes(`(${code})`)) return base;
  return `${base} (${code})`;
}
