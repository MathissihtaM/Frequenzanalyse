"use client";

import { useMemo } from "react";
import type { StatisticsNavItem } from "@/lib/statistics-sidebar-nav";
import { useLocale } from "@/lib/i18n/locale-context";
import { translateStatisticsNavRoot } from "@/lib/i18n/translate-nav";

export function useTranslatedStatisticsNavRoot(navRoot: StatisticsNavItem): StatisticsNavItem {
  const { locale } = useLocale();
  return useMemo(() => translateStatisticsNavRoot(navRoot, locale), [navRoot, locale]);
}
