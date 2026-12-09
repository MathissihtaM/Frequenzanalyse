"use client";
import "@/lib/i18n/ns/explorer";
import "@/lib/i18n/ns/figures";

import SourceBrowser from "./SourceBrowser";

import Icon from "@/components/ui/Icon";
import type { CatalogEntry } from "@/lib/entsoe-catalog";
import { useStatisticsSourceCatalog } from "@/lib/use-statistics-source-catalog";
import { explorerSourceKey } from "@/lib/explorer-source-key";
import type { ExplorerSeriesConfig } from "@/lib/explorer-types";
import {
  buildVariableDisplayName,
  getCatalogDisplayLabel,
  localizeCatalogEntry,
  suggestVariableNameFromCatalog,
} from "@/lib/i18n/catalog-labels";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";
import { DEFAULT_ZONE as zone, formatZoneCode } from "@/lib/zone-labels";

function uniqueName(base: string, taken: ReadonlySet<string>): string {
  if (!taken.has(base)) return base;
  let i = 2;
  while (taken.has(`${base}_${i}`)) i += 1;
  return `${base}_${i}`;
}

type Props = {
  onClose: () => void;
  onAdd: (config: ExplorerSeriesConfig) => void;
  takenVariableNames: ReadonlySet<string>;
  /** Series already in the chart, as `catalogId@zone`, shown as added. */
  presentKeys: ReadonlySet<string>;
  nextColor: string;
  blobDisplayLabelByCatalogId?: Record<string, string>;
  disabled?: boolean;
};

/** Inline "Daten hinzufügen" panel: search the catalog for one zone and add a series in one click. */
export default function DataPickerPanel({
  onClose,
  onAdd,
  takenVariableNames,
  presentKeys,
  nextColor,
  blobDisplayLabelByCatalogId,
  disabled,
}: Props) {
  const t = useTranslations();
  const { locale } = useLocale();
  const { catalog, loaded: catalogLoaded } = useStatisticsSourceCatalog(zone);
  const labelFor = (entry: CatalogEntry) => getCatalogDisplayLabel(entry, locale, blobDisplayLabelByCatalogId?.[explorerSourceKey(entry.id, zone)])
    .replace(new RegExp(`\\s*\\((?:${zone}|${formatZoneCode(zone)})\\)$`), "");

  const add = (entry: CatalogEntry) => {
    if (!catalogLoaded || !catalog.some((source) => source.id === entry.id)) return;
    const name = uniqueName(suggestVariableNameFromCatalog(entry), takenVariableNames);
    onAdd({
      sources: [{ catalogId: entry.id, zone, pipeline: [] }],
      sourceFormula: "",
      variableName: name,
      displayName: buildVariableDisplayName(entry, locale),
      color: nextColor,
    });
  };

  return (
    <aside className="pm-picker" aria-labelledby="pm-picker-h">
      <div className="pm-picker-head">
        <h2 id="pm-picker-h">{t("explorer.addVariable")}</h2>
        <button type="button" onClick={onClose} aria-label={t("common.close")}>
          <Icon name="close" size={14} strokeWidth={2} />
        </button>
      </div>
      <SourceBrowser entries={catalog} locale={locale} labelFor={labelFor} renderEntry={entry => {
          const label = labelFor(entry);
          const loc = localizeCatalogEntry(entry, locale);
          const sub = [loc.group, loc.unit].filter(Boolean).join(" · ");
          const added = presentKeys.has(`${entry.id}@${zone}`);
          return (
            <div key={entry.id} className="pm-picker-row">
              <div>
                <strong>{label}</strong>
                <span>{sub}</span>
              </div>
              <button type="button" onClick={() => add(entry)} disabled={disabled || added}>
                {added ? "✓" : t("explorer.add")}
              </button>
            </div>
          );
        }} />
    </aside>
  );
}
