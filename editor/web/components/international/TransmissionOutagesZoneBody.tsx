"use client";
import "@/lib/i18n/ns/statistics";

import StatPageHeader from "@/components/StatPageHeader";
import ProductionOutagesPanel from "@/components/generation/ProductionOutagesPanel";
import { entsoeZoneLabel } from "@/lib/entsoe-neighbor-labels";
import type { EntsoBorderZone } from "@/lib/entsoe-border-zones";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";

type Props = {
  zone: EntsoBorderZone;
  path: string;
  blobPath: string;
};

export default function TransmissionOutagesZoneBody({ zone, path, blobPath }: Props) {
  const t = useTranslations();
  const { locale } = useLocale();
  const zoneLabel = entsoeZoneLabel(zone, locale);

  return (
    <>
      <StatPageHeader
        title={t("statistics.transmissionOutagesTitle", { zone: zoneLabel })}
        href={path}
      />
      <ProductionOutagesPanel
        blobPath={blobPath}
        loadingMessage={t("statistics.loadingTransmissionOutages")}
      />
    </>
  );
}
