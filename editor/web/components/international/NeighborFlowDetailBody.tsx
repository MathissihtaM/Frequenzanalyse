"use client";
import "@/lib/i18n/ns/statistics";

import Link from "next/link";

import StatPageHeader from "@/components/StatPageHeader";
import NeighborPhysicalFlowsChart from "@/components/international/NeighborPhysicalFlowsChart";
import type { NeighborIso3 } from "@/figures/types";
import { neighborDisplayName } from "@/lib/entsoe-neighbor-labels";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";

type Props = {
  neighbor: NeighborIso3;
  path: string;
};

export default function NeighborFlowDetailBody({ neighbor, path }: Props) {
  const t = useTranslations();
  const { locale } = useLocale();
  const name = neighborDisplayName(neighbor, locale);

  return (
    <>
      <p className="mb-4">
        <Link
          href="/europe-flows"
          className="inline-flex items-center gap-1.5 text-sm text-neutral-600 transition-colors hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100"
        >
          <span aria-hidden className="text-base leading-none">
            ←
          </span>
          {t("statistics.backToMap")}
        </Link>
      </p>
      <StatPageHeader
        title={t("statistics.borderFlowTitle", { neighbor: name })}
        href={path}
        favoriteLabel={t("statistics.borderFlowFavorite", { neighbor: name })}
      />
      <NeighborPhysicalFlowsChart neighbor={neighbor} />
    </>
  );
}
