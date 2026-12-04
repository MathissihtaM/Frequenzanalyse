"use client";
import "@/lib/i18n/ns/explorer";
import "@/lib/i18n/ns/figures";

import { useEffect, useMemo, useRef, useState } from "react";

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
import type { TranslationKey } from "@/lib/i18n/messages.generated";
import { DEFAULT_ZONE as zone, formatZoneCode } from "@/lib/zone-labels";

const CATEGORY_ORDER: CatalogEntry["category"][] = ["markt", "erzeugung", "last", "international", "netz"];
const CATEGORY_KEY: Record<CatalogEntry["category"], TranslationKey> = {
  markt: "explorer.categoryMarkt",
  erzeugung: "explorer.categoryErzeugung",
  last: "explorer.categoryLast",
  international: "explorer.categoryInternational",
  netz: "explorer.categoryNetz",
};
const PAGE = 40;

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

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
  const [category, setCategory] = useState<CatalogEntry["category"] | "all">("all");
  const [query, setQuery] = useState("");
  const [all, setAll] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { inputRef.current?.focus(); }, []);

  const { catalog, loaded: catalogLoaded } = useStatisticsSourceCatalog(zone);
  const categories = useMemo(() => CATEGORY_ORDER.filter((c) => catalog.some((e) => e.category === c)), [catalog]);

  const rows = useMemo(() => {
    const q = norm(query);
    return catalog
      .filter((e) => category === "all" || e.category === category)
      .map((e) => {
        const loc = localizeCatalogEntry(e, locale);
        // The zone is already chosen above; "(DE-LU)" on every row is noise.
        const label = getCatalogDisplayLabel(e, locale, blobDisplayLabelByCatalogId?.[explorerSourceKey(e.id, zone)])
          .replace(new RegExp(`\\s*\\((?:${zone}|${formatZoneCode(zone)})\\)$`), "");
        return { entry: e, label, sub: [t(CATEGORY_KEY[e.category]), loc.group, loc.unit].filter(Boolean).join(" · ") };
      })
      .filter((r) => !q || norm(`${r.label} ${r.sub}`).includes(q));
  }, [catalog, category, query, locale, blobDisplayLabelByCatalogId, zone, t]);

  const shown = all ? rows : rows.slice(0, PAGE);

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
      <input
        ref={inputRef}
        type="search"
        value={query}
        onChange={(e) => { setQuery(e.target.value); setAll(false); }}
        placeholder={t("explorer.searchPlaceholder")}
        aria-label={t("explorer.searchPlaceholder")}
        className="pm-picker-search"
      />
      <div className="pm-picker-filters">
        <label className="pm-zonechip">
          <span aria-hidden>
            {t("explorer.topic")}: {category === "all" ? t("explorer.topicAll") : t(CATEGORY_KEY[category])} ▾
          </span>
          <select value={category} onChange={(e) => { setCategory(e.target.value as typeof category); setAll(false); }} aria-label={t("explorer.topic")}>
            <option value="all">{t("explorer.topicAll")}</option>
            {categories.map((c) => <option key={c} value={c}>{t(CATEGORY_KEY[c])}</option>)}
          </select>
        </label>
      </div>
      <span className="pm-picker-count" role="status">{catalogLoaded ? `${rows.length} Treffer` : t("explorer.loading")}</span>
      <div className="pm-picker-list">
        {shown.map(({ entry, label, sub }) => {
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
        })}
      </div>
      {rows.length > PAGE ? (
        <button type="button" className="pm-picker-more" onClick={() => setAll((v) => !v)}>
          {all ? "−" : t("figures.plantAllCount", { count: String(rows.length) })}
        </button>
      ) : null}
    </aside>
  );
}
