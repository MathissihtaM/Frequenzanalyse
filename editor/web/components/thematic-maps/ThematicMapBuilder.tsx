"use client";

import { useCallback, useMemo, useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

import { ThematicMapLoader } from "@/components/thematic-maps/ThematicMapLoader";
import { ColorStopsEditor } from "@/components/thematic-maps/ColorStopsEditor";
import { CategoryColorEditor } from "@/components/thematic-maps/CategoryColorEditor";
import { useAuth } from "@/lib/auth-context";
import { useLocale, useTranslations, type TranslateFn } from "@/lib/i18n/locale-context";
import {
  filterFieldsForEnergyType,
  vizFieldsForEnergyType,
} from "@/lib/thematic-maps/field-registry";
import { defaultVizChannelForField, normalizeVizChannel } from "@/lib/thematic-maps/viz-channel-defaults";
import { normalizeDisplayMode } from "@/lib/thematic-maps/feature-metric";
import {
  type CategoryColorConfig,
  type FilterGroup,
  type MastrEnergyType,
  type MissingDataMode,
  type ThematicConstraint,
  type ThematicConstraintOperator,
  type ThematicMapConfig,
  type VizChannel,
  type VizDisplayMode,
  type HexbinAggregate,
  type WindLocationScope,
} from "@/lib/thematic-maps/types";
import {
  defaultOperatorForField,
  energyTypeSelectOptions,
  normalizeThematicMapConfig,
} from "@/lib/thematic-maps/thematic-config-utils";
import {
  defaultHexbinAggregate,
  isSummableHexField,
} from "@/lib/thematic-maps/hexbin-aggregate";
import {
  defaultHexbinDensityChannel,
  normalizeHexbinDensityConfig,
} from "@/lib/thematic-maps/hexbin-density";
import {
  DEFAULT_HEX_RADIUS_PX,
  MAX_HEX_RADIUS_PX,
  MIN_HEX_RADIUS_PX,
} from "@/lib/thematic-maps/hexbin-geojson";
import {
  WIND_MANUFACTURER_BRANDS,
  WIND_MANUFACTURER_OTHER_COLOR,
  WIND_MANUFACTURER_OTHER_LABEL,
  brandFilterConstraint,
} from "@/lib/thematic-maps/wind-manufacturer-brands";
import { defaultOperatorCategoryColor } from "@/lib/thematic-maps/operator-category-colors";
import { searchOperatorGroups } from "@/lib/mastr-operator-group";
import {
  filterFieldHasAutocomplete,
  searchGridOperators,
  searchRegelzoneSuggestions,
} from "@/lib/mastr-grid-operator-search";
import { saveUserMap } from "@/lib/user-data";

const OPERATOR_IDS: ThematicConstraintOperator[] = [
  "=",
  "!=",
  ">",
  ">=",
  "<",
  "<=",
  "contains",
  "is_set",
  "is_empty",
];

function operatorLabel(id: ThematicConstraintOperator, t: TranslateFn): string {
  if (id === "contains") return t("thematicMaps.opContains");
  if (id === "is_set") return t("thematicMaps.opIsSet");
  if (id === "is_empty") return t("thematicMaps.opIsEmpty");
  return id;
}

function emptyGroup(): FilterGroup {
  return { logic: "and", constraints: [] };
}

type Props = {
  initialConfig?: ThematicMapConfig;
  initialName?: string;
};

function initialBuilderState(initialConfig?: ThematicMapConfig) {
  const migrated = initialConfig ? normalizeThematicMapConfig(initialConfig) : undefined;
  return {
    energyType: migrated?.energyType ?? ("pv" as MastrEnergyType),
    filterGroups: migrated?.filterGroups?.length ? migrated.filterGroups : [emptyGroup()],
    categoryColor: migrated?.categoryColor,
  };
}

export function ThematicMapBuilder({ initialConfig, initialName }: Props) {
  const t = useTranslations();
  const { locale } = useLocale();
  const router = useRouter();
  const { user } = useAuth();
  const initial = useMemo(() => initialBuilderState(initialConfig), [initialConfig]);
  const [name, setName] = useState(initialName ?? t("thematicMaps.defaultMapName"));
  const [energyType, setEnergyType] = useState<MastrEnergyType>(initial.energyType);
  const [filterGroups, setFilterGroups] = useState<FilterGroup[]>(initial.filterGroups);
  const [colorChannel, setColorChannel] = useState<VizChannel | undefined>(() =>
    initialConfig?.color
      ? normalizeVizChannel(initialConfig.color, initialConfig.energyType)
      : undefined,
  );
  const [sizeChannel, setSizeChannel] = useState<VizChannel | undefined>(initialConfig?.size);
  const [displayMode, setDisplayMode] = useState<VizDisplayMode>(
    normalizeDisplayMode(initialConfig?.displayMode as "points" | "heatmap" | "hexbin" | undefined),
  );
  const [hexbinAggregate, setHexbinAggregate] = useState<HexbinAggregate>(
    initialConfig?.hexbinAggregate ??
      (initialConfig?.color ? defaultHexbinAggregate(initialConfig.color.field) : "mean"),
  );
  const [hexRadiusPx, setHexRadiusPx] = useState(
    initialConfig?.hexRadiusPx ?? DEFAULT_HEX_RADIUS_PX,
  );
  const [pointScale, setPointScale] = useState(initialConfig?.pointScale ?? 1);
  const [missingData, setMissingData] = useState<MissingDataMode>(
    initialConfig?.missingData ?? "hide",
  );
  const [windLocationScope, setWindLocationScope] = useState<WindLocationScope>(
    initialConfig?.windLocationScope ?? "both",
  );
  const [saving, setSaving] = useState(false);
  const [shared, setShared] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // ── Hersteller (nur Wind) ───────────────────────────────────────────────
  const [selectedBrandKeys, setSelectedBrandKeys] = useState<Set<string>>(() => {
    // Brand-Keys aus initialConfig ableiten, damit der Sync-Effect sie nicht löscht
    if (!initialConfig?.filterGroups) return new Set<string>();
    const herstellerConstraint = initialConfig.filterGroups
      .flatMap((g) => g.constraints)
      .find((c) => c.field === "hersteller");
    if (!herstellerConstraint || !Array.isArray(herstellerConstraint.value)) return new Set<string>();
    // Werte können Strings oder Zahlen sein — normalisiere auf String
    const ids = new Set(herstellerConstraint.value.map(String));
    const keys = new Set<string>();
    for (const b of WIND_MANUFACTURER_BRANDS) {
      if (b.catalogIdStrings.some((id) => ids.has(id))) keys.add(b.key);
    }
    return keys;
  });
  const [categoryColor, setCategoryColor] = useState<CategoryColorConfig | undefined>(
    initial.categoryColor,
  );

  const [activeSuggestion, setActiveSuggestion] = useState<{ gi: number; ci: number } | null>(null);
  const [filterSuggestions, setFilterSuggestions] = useState<
    { label: string; query: string }[]
  >([]);
  const [filterSugLoading, setFilterSugLoading] = useState(false);
  const filterSugTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const filterFields = useMemo(() => filterFieldsForEnergyType(energyType, locale), [energyType, locale]);
  const vizFields = useMemo(() => vizFieldsForEnergyType(energyType, locale), [energyType, locale]);
  const effectiveHexColorChannel = useMemo(() => {
    if (displayMode !== "hexbin") return undefined;
    if (colorChannel?.field === "bruttoleistungKw") return colorChannel;
    return defaultHexbinDensityChannel(energyType);
  }, [colorChannel, displayMode, energyType]);

  const config: ThematicMapConfig = useMemo(
    () => {
      const hexMode = displayMode === "hexbin";
      const baseConfig: ThematicMapConfig = {
        energyType,
        filterGroups: filterGroups.filter((g) => g.constraints.length > 0),
        color: categoryColor ? undefined : hexMode ? effectiveHexColorChannel : colorChannel,
        size: displayMode === "hexbin" ? undefined : sizeChannel,
        categoryColor,
        displayMode,
        hexbinAggregate:
          displayMode === "hexbin"
            ? colorChannel && hexbinAggregate === "sum" && !isSummableHexField(colorChannel.field)
              ? "mean"
              : hexbinAggregate
            : undefined,
        hexRadiusPx: displayMode === "hexbin" ? hexRadiusPx : undefined,
        pointScale,
        missingData,
        windLocationScope: energyType === "wind" ? windLocationScope : undefined,
        title: name,
      };
      return hexMode ? normalizeHexbinDensityConfig(baseConfig) : baseConfig;
    },
    [
      categoryColor,
      colorChannel,
      displayMode,
      effectiveHexColorChannel,
      hexbinAggregate,
      hexRadiusPx,
      energyType,
      filterGroups,
      missingData,
      name,
      pointScale,
      sizeChannel,
      windLocationScope,
    ],
  );

  // ── Hersteller: Brand togglen ───────────────────────────────────────────
  const toggleBrand = useCallback((key: string) => {
    setSelectedBrandKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  // Hersteller-Filter in filterGroups spiegeln
  useEffect(() => {
    if (energyType !== "wind") return;
    const keys = [...selectedBrandKeys];
    const constraint = keys.length > 0 ? brandFilterConstraint(keys) : undefined;
    setFilterGroups((groups) => {
      // Erste Gruppe: bestehenden Hersteller-Constraint ersetzen/entfernen
      const updated = groups.map((g, i) => {
        if (i !== 0) return g;
        const withoutManu = g.constraints.filter((c) => c.field !== "hersteller");
        return {
          ...g,
          constraints: constraint ? [...withoutManu, constraint] : withoutManu,
        };
      });
      if (updated.every((g) => g.constraints.length === 0)) return [emptyGroup()];
      return updated;
    });
  }, [selectedBrandKeys, energyType]);

  // Kategoriale Farben aus Marken ableiten
  const applyBrandColors = useCallback(() => {
    const brands = WIND_MANUFACTURER_BRANDS.filter((b) => selectedBrandKeys.has(b.key));
    if (brands.length === 0) { setCategoryColor(undefined); return; }
    setCategoryColor({
      field: "hersteller",
      categories: brands.map((b) => ({
        label: b.label,
        match: b.catalogIdStrings,
        color: b.defaultColor,
      })),
      otherColor: WIND_MANUFACTURER_OTHER_COLOR,
      otherLabel: WIND_MANUFACTURER_OTHER_LABEL,
    });
  }, [selectedBrandKeys]);

  // Autocomplete für Betreiber / Netzbetreiber / Regelzone
  useEffect(() => {
    if (filterSugTimer.current) clearTimeout(filterSugTimer.current);
    if (!activeSuggestion) {
      setFilterSuggestions([]);
      return;
    }
    const { gi, ci } = activeSuggestion;
    const constraint = filterGroups[gi]?.constraints[ci];
    if (!constraint || !filterFieldHasAutocomplete(constraint.field)) {
      setFilterSuggestions([]);
      return;
    }
    const q = String(constraint.value ?? "").trim();
    if (q.length < 2) {
      setFilterSuggestions([]);
      return;
    }

    if (constraint.field === "regelzone") {
      setFilterSuggestions(searchRegelzoneSuggestions(q));
      return;
    }

    filterSugTimer.current = setTimeout(async () => {
      setFilterSugLoading(true);
      try {
        if (constraint.field === "betreiberName") {
          const groups = await searchOperatorGroups(q);
          setFilterSuggestions(
            groups.slice(0, 8).map((g) => ({ label: g.label, query: g.query })),
          );
        } else {
          setFilterSuggestions(await searchGridOperators(q));
        }
      } catch {
        setFilterSuggestions([]);
      } finally {
        setFilterSugLoading(false);
      }
    }, 350);
    return () => { if (filterSugTimer.current) clearTimeout(filterSugTimer.current); };
  }, [activeSuggestion, filterGroups]);

  const setColorField = useCallback(
    (field: string) => {
      const vizType = energyType === "all" ? "pv" : energyType;
      setColorChannel(field ? defaultVizChannelForField(field, vizType) : undefined);
      if (field) setHexbinAggregate(defaultHexbinAggregate(field));
    },
    [energyType],
  );

  const setSizeField = useCallback(
    (field: string) => {
      const vizType = energyType === "all" ? "pv" : energyType;
      setSizeChannel(field ? defaultVizChannelForField(field, vizType) : undefined);
    },
    [energyType],
  );

  const addConstraint = useCallback((groupIdx: number) => {
    setFilterGroups((groups) => {
      const next = [...groups];
      const field = filterFields[0]?.firestore ?? "bruttoleistungKw";
      const c: ThematicConstraint = { field, operator: ">=", value: 100 };
      next[groupIdx] = {
        ...next[groupIdx]!,
        constraints: [...next[groupIdx]!.constraints, c],
      };
      return next;
    });
  }, [filterFields]);

  const addGroup = useCallback(() => {
    setFilterGroups((g) => [...g, emptyGroup()]);
  }, []);

  const updateConstraint = useCallback(
    (groupIdx: number, cIdx: number, patch: Partial<ThematicConstraint>) => {
      setFilterGroups((groups) => {
        const next = groups.map((g) => ({ ...g, constraints: [...g.constraints] }));
        const c = next[groupIdx]?.constraints[cIdx];
        if (!c) return groups;
        const updated = { ...c, ...patch };
        if (patch.field && patch.field !== c.field) {
          updated.operator = defaultOperatorForField(patch.field);
        }
        next[groupIdx]!.constraints[cIdx] = updated;
        return next;
      });
      if (
        filterFieldHasAutocomplete(patch.field ?? filterGroups[groupIdx]?.constraints[cIdx]?.field ?? "") ||
        (patch.value !== undefined &&
          filterFieldHasAutocomplete(filterGroups[groupIdx]?.constraints[cIdx]?.field ?? ""))
      ) {
        setActiveSuggestion({ gi: groupIdx, ci: cIdx });
      }
      if (patch.field && !filterFieldHasAutocomplete(patch.field)) {
        setActiveSuggestion((prev) =>
          prev?.gi === groupIdx && prev.ci === cIdx ? null : prev,
        );
      }
    },
    [filterGroups],
  );

  const applyFilterSuggestion = useCallback(
    (groupIdx: number, cIdx: number, suggestion: { label: string; query: string }) => {
      updateConstraint(groupIdx, cIdx, { value: suggestion.query });
      if (energyType === "all" && filterGroups[groupIdx]?.constraints[cIdx]?.field === "betreiberName") {
        setCategoryColor((prev) =>
          prev?.field === "energy_type" ? prev : defaultOperatorCategoryColor(),
        );
      }
      setFilterSuggestions([]);
      setActiveSuggestion(null);
    },
    [energyType, filterGroups, updateConstraint],
  );

  const removeConstraint = useCallback((groupIdx: number, cIdx: number) => {
    setFilterGroups((groups) => {
      const next = groups.map((g) => ({
        ...g,
        constraints: g.constraints.filter((_, i) => i !== cIdx),
      }));
      return next.filter((g) => g.constraints.length > 0).length ? next : [emptyGroup()];
    });
  }, []);

  const handleSave = async () => {
    if (!user) {
      setError(t("thematicMaps.signInToSave"));
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const saved = await saveUserMap(user.uid, name, config, { shared });
      router.push(`/maps/view?id=${encodeURIComponent(saved.id)}&owner=${encodeURIComponent(user.uid)}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("thematicMaps.saveFailed"));
    } finally {
      setSaving(false);
    }
  };

  const filterPlaceholder = (field: string) => {
    if (field === "betreiberName") return t("thematicMaps.placeholderOperator");
    if (field === "netzbetreiberName") return t("thematicMaps.placeholderGridOperator");
    if (field === "regelzone") return t("thematicMaps.placeholderControlZone");
    if (field === "energy_type") return t("thematicMaps.placeholderEnergyType");
    return undefined;
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
      <aside className="w-full shrink-0 overflow-y-auto border-b border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-950 lg:w-96 lg:border-b-0 lg:border-r">
        <h1 className="mb-4 text-lg font-semibold">{t("thematicMaps.builderTitle")}</h1>

        <label className="mb-3 block text-sm">
          <span className="mb-1 block text-neutral-600">{t("thematicMaps.name")}</span>
          <input
            className="w-full rounded-md border border-neutral-300 px-2 py-1.5 dark:border-neutral-700 dark:bg-neutral-900"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>

        <label className="mb-3 block text-sm">
          <span className="mb-1 block text-neutral-600">{t("thematicMaps.energyType")}</span>
          <select
            className="w-full rounded-md border border-neutral-300 px-2 py-1.5 dark:border-neutral-700 dark:bg-neutral-900"
            value={energyType}
            onChange={(e) => {
              setEnergyType(e.target.value as MastrEnergyType);
              setColorChannel(undefined);
              setSizeChannel(undefined);
            }}
          >
            {energyTypeSelectOptions(locale).map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          {energyType === "all" ? (
            <span className="mt-1 block text-xs text-neutral-500">
              {t("thematicMaps.energyTypeAllHint")}
            </span>
          ) : null}
        </label>

        {energyType === "wind" ? (
          <label className="mb-3 block text-sm">
            <span className="mb-1 block text-neutral-600">{t("thematicMaps.windLocation")}</span>
            <select
              className="w-full rounded-md border border-neutral-300 px-2 py-1.5 dark:border-neutral-700 dark:bg-neutral-900"
              value={windLocationScope}
              onChange={(e) => setWindLocationScope(e.target.value as WindLocationScope)}
            >
              <option value="both">{t("thematicMaps.windBoth")}</option>
              <option value="land">{t("thematicMaps.windLand")}</option>
              <option value="sea">{t("thematicMaps.windSea")}</option>
            </select>
          </label>
        ) : null}

        {energyType === "wind" ? (
          <section className="mb-4">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-sm font-medium">{t("thematicMaps.manufacturers")}</h2>
              {selectedBrandKeys.size > 0 && (
                <button
                  type="button"
                  className="text-xs text-neutral-700 hover:text-neutral-900 hover:underline dark:text-neutral-400 dark:hover:text-neutral-200"
                  onClick={applyBrandColors}
                >
                  {t("thematicMaps.colorByManufacturer")}
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {WIND_MANUFACTURER_BRANDS.map((brand) => {
                const active = selectedBrandKeys.has(brand.key);
                return (
                  <button
                    key={brand.key}
                    type="button"
                    onClick={() => toggleBrand(brand.key)}
                    className={`rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors ${
                      active
                        ? "border-transparent text-white"
                        : "border-neutral-300 text-neutral-700 hover:border-neutral-400 dark:border-neutral-600 dark:text-neutral-300"
                    }`}
                    style={active ? { backgroundColor: brand.defaultColor, borderColor: brand.defaultColor } : {}}
                  >
                    {brand.label}
                  </button>
                );
              })}
              {selectedBrandKeys.size > 0 && (
                <button
                  type="button"
                  className="rounded-full border border-neutral-300 px-2.5 py-0.5 text-xs text-neutral-500 hover:border-red-400 hover:text-red-600 dark:border-neutral-600"
                  onClick={() => { setSelectedBrandKeys(new Set()); setCategoryColor(undefined); }}
                >
                  {t("thematicMaps.reset")}
                </button>
              )}
            </div>
            {categoryColor && (
              <div className="mt-2">
                <CategoryColorEditor config={categoryColor} onChange={setCategoryColor} />
              </div>
            )}
          </section>
        ) : null}

        <section className="mb-4">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-medium">{t("thematicMaps.filtersOr")}</h2>
            <button type="button" className="text-xs text-neutral-700 hover:text-neutral-900 hover:underline dark:text-neutral-400 dark:hover:text-neutral-200" onClick={addGroup}>
              {t("thematicMaps.addGroup")}
            </button>
          </div>
          {filterGroups.map((group, gi) => (
            <div key={gi} className="mb-3 rounded-md border border-neutral-200 p-2 dark:border-neutral-800">
              {gi > 0 ? <p className="mb-1 text-xs font-medium text-neutral-500">{t("thematicMaps.or")}</p> : null}
              {group.constraints.map((c, ci) => {
                const showSuggestions =
                  activeSuggestion?.gi === gi &&
                  activeSuggestion.ci === ci &&
                  filterFieldHasAutocomplete(c.field);
                return (
                <div key={ci} className="mb-2 grid grid-cols-1 gap-1">
                  <select
                    className="rounded border border-neutral-300 px-1 py-1 text-xs dark:border-neutral-700 dark:bg-neutral-900"
                    value={c.field}
                    onChange={(e) => updateConstraint(gi, ci, { field: e.target.value })}
                  >
                    {filterFields.map((f) => (
                      <option key={f.firestore} value={f.firestore}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                  <div className="flex gap-1">
                    <select
                      className="rounded border border-neutral-300 px-1 py-1 text-xs dark:border-neutral-700 dark:bg-neutral-900"
                      value={c.operator}
                      onChange={(e) =>
                        updateConstraint(gi, ci, {
                          operator: e.target.value as ThematicConstraintOperator,
                        })
                      }
                    >
                      {OPERATOR_IDS.map((o) => (
                        <option key={o} value={o}>
                          {operatorLabel(o, t)}
                        </option>
                      ))}
                    </select>
                    {!["is_set", "is_empty"].includes(c.operator) ? (
                      <div className="relative min-w-0 flex-1">
                        <input
                          className="w-full rounded border border-neutral-300 px-1 py-1 text-xs dark:border-neutral-700 dark:bg-neutral-900"
                          value={String(c.value ?? "")}
                          placeholder={filterPlaceholder(c.field)}
                          onFocus={() => {
                            if (filterFieldHasAutocomplete(c.field)) setActiveSuggestion({ gi, ci });
                          }}
                          onBlur={() => {
                            window.setTimeout(() => {
                              setActiveSuggestion((prev) =>
                                prev?.gi === gi && prev.ci === ci ? null : prev,
                              );
                            }, 150);
                          }}
                          onChange={(e) => updateConstraint(gi, ci, { value: e.target.value })}
                        />
                        {showSuggestions && filterSugLoading ? (
                          <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-neutral-400">…</span>
                        ) : null}
                        {showSuggestions && filterSuggestions.length > 0 ? (
                          <ul className="absolute left-0 right-0 top-full z-30 max-h-48 overflow-y-auto rounded-b border border-neutral-200 bg-white shadow-md dark:border-neutral-700 dark:bg-neutral-900">
                            {filterSuggestions.map((s) => (
                              <li key={`${s.query}-${s.label}`}>
                                <button
                                  type="button"
                                  className="w-full px-2 py-1.5 text-left text-xs hover:bg-neutral-50 dark:hover:bg-neutral-800"
                                  onMouseDown={(e) => e.preventDefault()}
                                  onClick={() => applyFilterSuggestion(gi, ci, s)}
                                >
                                  {s.label}
                                </button>
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </div>
                    ) : null}
                    <button
                      type="button"
                      className="text-xs text-red-600"
                      onClick={() => removeConstraint(gi, ci)}
                    >
                      ×
                    </button>
                  </div>
                </div>
              );
              })}
              <button type="button" className="text-xs text-neutral-700 hover:text-neutral-900 hover:underline dark:text-neutral-400 dark:hover:text-neutral-200" onClick={() => addConstraint(gi)}>
                {t("thematicMaps.addCondition")}
              </button>
            </div>
          ))}
        </section>

        <section className="mb-4 space-y-2">
          <h2 className="text-sm font-medium">{t("thematicMaps.display")}</h2>
          <label className="block text-xs">
            {t("thematicMaps.displayType")}
            <select
              className="mt-1 w-full rounded border border-neutral-300 px-2 py-1 dark:border-neutral-700 dark:bg-neutral-900"
              value={displayMode}
              onChange={(e) => {
                const mode = e.target.value as VizDisplayMode;
                setDisplayMode(mode);
                if (mode === "hexbin") setSizeChannel(undefined);
              }}
            >
              <option value="points">{t("thematicMaps.points")}</option>
              <option value="hexbin">{t("thematicMaps.hexbin")}</option>
            </select>
          </label>
          {displayMode === "hexbin" ? (
            <p className="rounded border border-neutral-200 bg-neutral-50 px-2 py-1.5 text-xs text-neutral-600 dark:border-neutral-800 dark:bg-neutral-900/40 dark:text-neutral-300">
              {t("thematicMaps.hexbinHint")}
            </p>
          ) : null}
          {displayMode === "hexbin" ? (
            <label className="block text-xs">
              <span className="flex items-center justify-between">
                <span>{t("thematicMaps.hexSize")}</span>
                <span className="tabular-nums text-neutral-500">{hexRadiusPx} px</span>
              </span>
              <input
                type="range"
                className="mt-1 w-full accent-neutral-900 dark:accent-neutral-100"
                min={MIN_HEX_RADIUS_PX}
                max={MAX_HEX_RADIUS_PX}
                step={1}
                value={hexRadiusPx}
                onChange={(e) => setHexRadiusPx(Number(e.target.value))}
              />
            </label>
          ) : null}
          {!categoryColor && displayMode === "hexbin" ? (
            <p className="text-xs text-neutral-500">{t("thematicMaps.colorPowerDensity")}</p>
          ) : !categoryColor ? (
            <label className="block text-xs">
              {t("thematicMaps.colorOptional")}
              <select
                className="mt-1 w-full rounded border border-neutral-300 px-2 py-1 dark:border-neutral-700 dark:bg-neutral-900"
                value={colorChannel?.field ?? ""}
                onChange={(e) => setColorField(e.target.value)}
              >
                <option value="">—</option>
                {vizFields.map((f) => (
                  <option key={f.firestore} value={f.firestore}>
                    {f.label}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          {(displayMode === "hexbin" && !categoryColor) ? (
            <ColorStopsEditor
              channel={effectiveHexColorChannel ?? defaultHexbinDensityChannel(energyType)}
              energyType={energyType === "all" ? "pv" : energyType}
              onChange={setColorChannel}
              unitLabelOverride="MW/km²"
            />
          ) : null}
          {displayMode !== "hexbin" && colorChannel && !categoryColor ? (
            <ColorStopsEditor
              channel={colorChannel}
              energyType={energyType === "all" ? "pv" : energyType}
              onChange={setColorChannel}
            />
          ) : null}
          {categoryColor ? (
            <div>
              <CategoryColorEditor config={categoryColor} onChange={setCategoryColor} />
              <p className="mt-1.5 text-[11px] text-neutral-500">
                {t("thematicMaps.categoryColorHint")}
              </p>
              <button
                type="button"
                className="mt-1 text-xs text-neutral-700 hover:text-neutral-900 hover:underline dark:text-neutral-400 dark:hover:text-neutral-200"
                onClick={() => {
                  setCategoryColor(undefined);
                  setColorField("bruttoleistungKw");
                }}
              >
                {t("thematicMaps.useGradientInstead")}
              </button>
              <button
                type="button"
                className="mt-1 ml-3 text-xs text-neutral-400 hover:text-red-500"
                onClick={() => setCategoryColor(undefined)}
              >
                {t("thematicMaps.removeCategoryColors")}
              </button>
            </div>
          ) : null}
          {displayMode === "points" ? (
            <label className="block text-xs">
              {t("thematicMaps.sizeOptional")}
              <select
                className="mt-1 w-full rounded border border-neutral-300 px-2 py-1 dark:border-neutral-700 dark:bg-neutral-900"
                value={sizeChannel?.field ?? ""}
                onChange={(e) => setSizeField(e.target.value)}
              >
                <option value="">—</option>
                {vizFields.map((f) => (
                  <option key={f.firestore} value={f.firestore}>
                    {f.label}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <label className="block text-xs">
            {t("thematicMaps.missingValues")}
            <select
              className="mt-1 w-full rounded border border-neutral-300 px-2 py-1 dark:border-neutral-700 dark:bg-neutral-900"
              value={missingData}
              onChange={(e) => setMissingData(e.target.value as MissingDataMode)}
            >
              <option value="hide">{t("thematicMaps.hideMissing")}</option>
              <option value="default">{t("thematicMaps.defaultMissing")}</option>
            </select>
          </label>
        </section>

        <label className="mb-4 flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={shared}
            onChange={(e) => setShared(e.target.checked)}
            className="accent-neutral-900 dark:accent-neutral-100"
          />
          {t("thematicMaps.allowShare")}
        </label>

        {error ? <p className="mb-2 text-sm text-red-600">{error}</p> : null}

        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="w-full rounded-md bg-neutral-900 px-3 py-2 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-50 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-200"
        >
          {saving ? t("thematicMaps.saving") : t("thematicMaps.saveMap")}
        </button>
      </aside>

      <div className="flex min-h-[50vh] flex-1 flex-col">
        <ThematicMapLoader
          config={config}
          title={name}
          className="min-h-[50vh] flex-1"
          showLoadingOverlay
        />
      </div>
    </div>
  );
}
