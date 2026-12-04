"use client";

import InfoTooltip from "@/components/InfoTooltip";
import {
  getStatPageInfo,
  SOURCE_ENTSOE,
  SOURCE_ENTSOE_URL,
  type DataSourceInfo,
} from "@/lib/data-source-info";
import { useLocale } from "@/lib/i18n/locale-context";
import { useZone } from "@/lib/zone/zone-context";

type Props = {
  href: string;
  /** Optional Beschreibungs-Override (z. B. aus `localizedStatPage`). */
  descriptionOverride?: string;
  className?: string;
  size?: "default" | "compact";
};

function resolveInfo(
  href: string,
  locale: ReturnType<typeof useLocale>["locale"],
  zone: string,
  descriptionOverride?: string,
): DataSourceInfo | undefined {
  const base = getStatPageInfo(href, locale, zone);
  const override = descriptionOverride?.trim();
  if (!base && !override) return undefined;
  const description = override || base?.description;
  if (!description) return undefined;
  return {
    description,
    source: base?.source ?? SOURCE_ENTSOE,
    sourceUrl: base?.sourceUrl ?? SOURCE_ENTSOE_URL,
  };
}

/** ℹ-Popover mit Seitenbeschreibung und Quelle (`getStatPageInfo`). */
export default function StatPageInfoTooltip({
  href,
  descriptionOverride,
  className,
  size = "default",
}: Props) {
  const { locale } = useLocale();
  const { zone } = useZone();
  const info = resolveInfo(href, locale, zone, descriptionOverride);
  if (!info) return null;
  return <InfoTooltip info={info} className={className} size={size} />;
}
