"use client";
import "@/lib/i18n/ns/map";

import OptionRow from "@/components/ui/OptionRow";
import SettingsCard from "@/components/ui/SettingsCard";
import { useTranslations } from "@/lib/i18n/locale-context";

import type { BorderFlowsSettingsDraft } from "@/figures/useBorderFlowsSettingsDraft";

type Props = {
  draft: BorderFlowsSettingsDraft;
};

export default function BorderFlowsSettingsDisplayTab({ draft }: Props) {
  const t = useTranslations();
  const { showFlows, showCenterBars } = draft.draft;

  return (
    <div className="space-y-6">
      <section>
        <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
          {t("map.bfmDisplayCard")}
        </h2>
        <SettingsCard className="mt-3" divided>
          <OptionRow
            type="checkbox"
            checked={showFlows}
            onChange={(checked) =>
              draft.setDraft((prev) => ({ ...prev, showFlows: checked }))
            }
            title={t("map.bfmShowBorderFlows")}
            description={t("map.bfmShowBorderFlowsHint")}
          />
          <OptionRow
            type="checkbox"
            checked={showCenterBars}
            onChange={(checked) =>
              draft.setDraft((prev) => ({ ...prev, showCenterBars: checked }))
            }
            title={t("map.bfmShowCenterBars")}
            description={t("map.bfmShowCenterBarsHint")}
          />
        </SettingsCard>
      </section>
    </div>
  );
}
