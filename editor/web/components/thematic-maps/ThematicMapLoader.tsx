"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo } from "react";
import type { ThematicMapConfig } from "@/lib/thematic-maps/types";

import { ThematicMapLoadingOverlay } from "@/components/thematic-maps/ThematicMapLoadingOverlay";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";
import { getLocalizedPresetName } from "@/lib/i18n/map-labels-localize";
import { trackEvent } from "@/lib/analytics";

function MapLoadingFallback() {
  const t = useTranslations();
  return (
    <div className="flex min-h-[400px] flex-1 items-center justify-center text-sm text-neutral-500">
      {t("common.mapLoading")}
    </div>
  );
}

const ThematicMapWithOverlay = dynamic(
  () => import("@/components/thematic-maps/ThematicMap").then((m) => m.ThematicMap),
  {
    ssr: false,
    loading: () => <ThematicMapLoadingOverlay className="min-h-[400px] flex-1" />,
  },
);

const ThematicMapPlain = dynamic(
  () => import("@/components/thematic-maps/ThematicMap").then((m) => m.ThematicMap),
  {
    ssr: false,
    loading: () => <MapLoadingFallback />,
  },
);

type Props = {
  config: ThematicMapConfig;
  title?: string;
  className?: string;
  customizeHref?: string;
  showLoadingOverlay?: boolean;
  analytics?: { mapKind: "template" | "builtin" | "user"; templateSlug?: string };
};

export function ThematicMapLoader({
  config,
  title,
  className,
  customizeHref,
  showLoadingOverlay = true,
  analytics,
}: Props) {
  const { locale } = useLocale();
  const Map = showLoadingOverlay ? ThematicMapWithOverlay : ThematicMapPlain;

  const displayTitle = useMemo(() => {
    if (analytics?.templateSlug) {
      return getLocalizedPresetName(analytics.templateSlug, locale);
    }
    return title;
  }, [analytics?.templateSlug, locale, title]);

  useEffect(() => {
    if (!analytics) return;
    void trackEvent({
      name: "thematic_map_viewed",
      params: { map_kind: analytics.mapKind, template_slug: analytics.templateSlug },
    });
  }, [analytics?.mapKind, analytics?.templateSlug]);

  return (
    <Map
      config={config}
      title={displayTitle}
      className={className}
      customizeHref={customizeHref}
      showLoadingOverlay={showLoadingOverlay}
    />
  );
}
