"use client";
import "@/lib/i18n/ns/map";

import OptionRow from "@/components/ui/OptionRow";
import SettingsCard from "@/components/ui/SettingsCard";
import { borderFlowsMetricById } from "@/lib/border-flows-map-metrics";
import { paletteLabelForId } from "@/lib/border-flows-choropleth";
import type { BfmPaletteId } from "@/figures/border-flows-config";
import { BFM_PALETTE_OPTIONS } from "@/figures/border-flows-config";
import { BorderFlowsChoroplethLegend } from "@/figures/BorderFlowsChoroplethLegend";
import { useLocale } from "@/lib/i18n/locale-context";
import type { TranslationKey } from "@/lib/i18n/messages.generated";

import type { BorderFlowsSettingsDraft } from "@/figures/useBorderFlowsSettingsDraft";

type Props = {
  draft: BorderFlowsSettingsDraft;
};

export default function BorderFlowsSettingsMetricTab({ draft }: Props) {
  const { t, locale } = useLocale();
  const { metricId, palette } = draft.draft;

  const selectedMetric = borderFlowsMetricById(metricId);
  const previewUnit =
    selectedMetric.kind === "blob" || selectedMetric.kind === "flows" ? selectedMetric.unit : "MW";
  const previewLabel =
    selectedMetric.kind === "blob" || selectedMetric.kind === "flows"
      ? t(selectedMetric.labelKey as TranslationKey)
      : t("map.bfmMetricScalePreview");

  return (
    <div className="space-y-6">
        <section>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            {t("map.bfmPaletteCard")}
          </h2>
          <SettingsCard className="mt-3" divided>
            {BFM_PALETTE_OPTIONS.map((opt) => (
              <OptionRow
                key={opt.id}
                type="radio"
                name="bfm-palette"
                checked={palette === opt.id}
                onChange={() =>
                  draft.setDraft((prev) => ({
                    ...prev,
                    palette: opt.id as BfmPaletteId,
                  }))
                }
                title={paletteLabelForId(opt.id, locale)}
              />
            ))}
          </SettingsCard>
          <div className="mt-3">
            <BorderFlowsChoroplethLegend
              label={previewLabel}
              unit={previewUnit}
              values={{ low: 0, mid: 50, high: 100 }}
              palette={palette}
            />
          </div>
        </section>
    </div>
  );
}
