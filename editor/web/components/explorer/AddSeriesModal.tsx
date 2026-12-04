"use client";
import "@/lib/i18n/ns/explorer";
import "@/styles/variable-editor.css";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import InfoTooltip from "@/components/InfoTooltip";
import SourceRow from "@/components/explorer/SourceRow";
import OperatorChip from "@/components/explorer/OperatorChip";
import { getOperatorById, defaultParamValues } from "@/lib/operator-registry";
import Icon from "@/components/ui/Icon";
import ModeTabs from "@/components/ui/ModeTabs";
import type { CatalogEntry, ExplorerPreset } from "@/lib/entsoe-catalog";
import {
  ENTSOE_CATALOG,
  EXPLORER_PRESETS,
} from "@/lib/entsoe-catalog";
import { catalogEntryById, catalogIdForZone } from "@/lib/catalog-zone";
import { explorerSourceKey } from "@/lib/explorer-source-key";
import { getCatalogEntryInfo } from "@/lib/data-source-info";
import { ensureEntsoeTitleCacheLoaded, getEntsoeTitleForBlobPath } from "@/lib/entsoe-blob-title-cache";
import type {
  ExplorerPipelineStep,
  ExplorerSeriesConfig,
  ExplorerVariableSource,
} from "@/lib/explorer-types";
import { EXPLORER_MAX_SERIES, EXPLORER_MAX_SOURCES_PER_VARIABLE } from "@/lib/explorer-types";
import { useTranslations } from "@/lib/i18n/locale-context";
import type { TranslationKey } from "@/lib/i18n/messages.generated";
import { localizedExplorerPreset } from "@/lib/i18n/explorer-localize";
import {
  buildVariableDisplayName,
  catalogDescriptionTemplate,
  getCatalogDisplayLabel,
  localizeCatalogEntry,
  suggestVariableNameFromCatalog,
} from "@/lib/i18n/catalog-labels";
import { useLocale } from "@/lib/i18n/locale-context";
import type { SyncZoneCode } from "@/lib/zone-labels";
import { DEFAULT_ZONE as activeZone } from "@/lib/zone-labels";
import { withoutLocalZonePrefix } from "@/lib/local-exploration-names";
import { EXPLORER_SERIES_PALETTE } from "@/lib/explorer-theme";
import { formulaAfterRemovingSource } from "@/lib/explorer-source-edit";
import { normalizeSourceFormula, renameSourceFormulaReferences, sourceFormulaForEditing, sourceFormulaLetter, sourceFormulaNameToken, uniqueSourceFormulaNames } from "@/lib/explorer-source-formula";
import { useModalFocus } from "@/lib/use-modal-focus";
import { comparisonSeriesForPreset } from "@/lib/explorer-comparison-preset";
import { useStatisticsSourceCatalog } from "@/lib/use-statistics-source-catalog";
import { sourceProviderLabel } from "@/lib/source-provider-label";
import { validateExplorerVariableName, validateFormula, variablesInFormula } from "@/lib/series-formula";

type EditingOperator = { sourceIndex: number; stepIndex: number } | null;

const SOURCE_CATEGORY_TAB_ORDER: CatalogEntry["category"][] = [
  "markt",
  "erzeugung",
  "last",
  "international",
  "netz",
];

const SOURCE_CATEGORY_TAB_KEYS: Record<CatalogEntry["category"], TranslationKey> = {
  markt: "explorer.categoryMarkt",
  erzeugung: "explorer.categoryErzeugung",
  last: "explorer.categoryLast",
  international: "explorer.categoryInternational",
  netz: "explorer.categoryNetz",
};

type SourceCategoryTab = CatalogEntry["category"] | "presets";

function uniqueVariableName(base: string, taken: Set<string>): string {
  if (!taken.has(base)) return base;
  let i = 2;
  while (taken.has(`${base}_${i}`)) i += 1;
  return `${base}_${i}`;
}

/** Kleinschreibung + Umlaute/Akzente entfernen — tolerantere Katalog-Suche. */
function normalizeSearchText(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

type PickIntent =
  | null
  | { kind: "first" }
  | { kind: "append" }
  | { kind: "replace"; index: number };

type Props = {
  open: boolean;
  onClose: () => void;
  onSave: (config: ExplorerSeriesConfig, editPreviousName?: string) => void;
  onSaveComparisonPreset: (configs: ExplorerSeriesConfig[]) => void;
  takenVariableNames: Set<string>;
  initial?: ExplorerSeriesConfig | null;
  defaultColor: string;
  blobDisplayLabelByCatalogId?: Record<string, string>;
  /** Nur für Re-Render: erhöhen, wenn sich der persistente Titel-Cache geändert hat. */
  titleCacheRevision?: number;
};

export default function AddSeriesModal({
  open,
  onClose,
  onSave,
  onSaveComparisonPreset,
  takenVariableNames,
  initial,
  defaultColor,
  blobDisplayLabelByCatalogId,
  titleCacheRevision = 0,
}: Props) {
  const t = useTranslations();
  const { locale } = useLocale();
  const [sourcePickerZone, setSourcePickerZone] = useState<SyncZoneCode>(activeZone);
  const { catalog: zoneCatalog, loaded: catalogLoaded } = useStatisticsSourceCatalog(sourcePickerZone);
  const selectablePresets = useMemo(() => EXPLORER_PRESETS.filter((preset) => preset.catalogIds.every((id) =>
    zoneCatalog.some((entry) => entry.id === catalogIdForZone(id, sourcePickerZone)),
  )), [zoneCatalog, sourcePickerZone]);
  const [step, setStep] = useState<"compose" | "select-source">("compose");
  const [pickIntent, setPickIntent] = useState<PickIntent>(null);
  const [sources, setSources] = useState<ExplorerVariableSource[]>([]);
  const [sourceFormula, setSourceFormula] = useState("");
  const [resultPipeline, setResultPipeline] = useState<ExplorerPipelineStep[]>([]);
  const [editingResultStep, setEditingResultStep] = useState<number | null>(null);
  /** Ein Name für Legende und interne Kennung (`displayName` und `variableName` werden gleich gesetzt). */
  const [variableName, setVariableName] = useState("");
  const [color, setColor] = useState(defaultColor);
  const [sourceCategoryTab, setSourceCategoryTab] = useState<SourceCategoryTab>("markt");
  const [searchQuery, setSearchQuery] = useState("");
  const [editingOperator, setEditingOperator] = useState<EditingOperator>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const categoryLabel = useCallback(
    (cat: CatalogEntry["category"]) => t(SOURCE_CATEGORY_TAB_KEYS[cat]),
    [t],
  );

  const searchQueryNorm = normalizeSearchText(searchQuery);
  const searchActive = searchQueryNorm.length > 0;

  const searchResults = useMemo(() => {
    if (!searchActive) return [];
    return zoneCatalog.filter((c) => {
      const localized = localizeCatalogEntry(c, locale);
      const displayLabel = blobDisplayLabelByCatalogId?.[explorerSourceKey(c.id, sourcePickerZone)] ?? "";
      const haystack = normalizeSearchText(
        [localized.label, localized.shortLabel, localized.unit, displayLabel, categoryLabel(c.category)].join(
          " ",
        ),
      );
      return haystack.includes(searchQueryNorm);
    })
      .map((c) => localizeCatalogEntry(c, locale))
      .map((c) => ({
        ...c,
        group: c.group ? `${categoryLabel(c.category)} · ${c.group}` : categoryLabel(c.category),
      }));
  }, [searchActive, searchQueryNorm, locale, blobDisplayLabelByCatalogId, categoryLabel, zoneCatalog, sourcePickerZone]);

  const visibleSourceCategories = useMemo(() => {
    const present = new Set(zoneCatalog.map((c) => c.category));
    return SOURCE_CATEGORY_TAB_ORDER.filter((id) => present.has(id));
  }, [zoneCatalog]);

  const sourceTabOptions = useMemo(() => {
    const opts: { id: SourceCategoryTab; label: string }[] = [];
    if (pickIntent?.kind === "first" && sources.length === 0 && selectablePresets.length > 0) {
      opts.push({ id: "presets", label: t("explorer.quickStart") });
    }
    for (const catId of visibleSourceCategories) {
      opts.push({ id: catId, label: categoryLabel(catId) });
    }
    return opts;
  }, [pickIntent, sources.length, selectablePresets.length, visibleSourceCategories, categoryLabel, t]);

  const catalogEntriesForSourceTab = useMemo(
    () => {
      if (sourceCategoryTab === "presets") return [];
      return zoneCatalog.filter((c) => c.category === sourceCategoryTab).map((c) =>
        localizeCatalogEntry(c, locale),
      );
    },
    [sourceCategoryTab, locale, zoneCatalog],
  );

  useEffect(() => {
    if (!open) return;
    setSearchQuery("");
    setEditingResultStep(null);
    setResultPipeline(initial?.resultPipeline?.map(step => ({...step, params:{...step.params}})) ?? []);
    if (initial) {
      const currentNames = uniqueSourceFormulaNames(initial.sources.map((source) => {
        const entry = catalogEntryById(ENTSOE_CATALOG, source.catalogId, source.zone);
        return entry ? getCatalogDisplayLabel(entry, locale) : source.formulaName ?? source.catalogId;
      }));
      const previousNames = initial.sources.map((source, index) => source.formulaName ?? currentNames[index]!);
      setSources(initial.sources.map((s, index) => ({ ...s, formulaName: currentNames[index], pipeline: [...s.pipeline] })));
      setSourcePickerZone((initial.sources[0]?.zone ?? activeZone) as SyncZoneCode);
      setSourceFormula(sourceFormulaForEditing(renameSourceFormulaReferences(initial.sourceFormula, previousNames, currentNames)));
      setVariableName(initial.variableName);
      setColor(initial.color);
      setStep("compose");
      setPickIntent(null);
      return;
    }
    setSources([]);
    setSourceFormula("");
    setVariableName("");
    setColor(defaultColor);
    setSourcePickerZone(activeZone);
    setPickIntent({ kind: "first" });
    setStep("select-source");
  }, [open, initial, defaultColor, activeZone, locale]);

  useEffect(() => {
    if (step !== "select-source") setSearchQuery("");
  }, [step]);

  useEffect(() => {
    if (!open) return;
    ensureEntsoeTitleCacheLoaded();
  }, [open, titleCacheRevision]);

  useEffect(() => {
    if (!open || step !== "select-source") return;
    const present = new Set(visibleSourceCategories);
    const firstId = sources.find((s) => s.catalogId)?.catalogId;
    const fromEntry = firstId
      ? catalogEntryById(ENTSOE_CATALOG, firstId, sources.find((s) => s.catalogId === firstId)?.zone)
      : undefined;
    if (fromEntry && present.has(fromEntry.category)) {
      setSourceCategoryTab(fromEntry.category);
      return;
    }
    // Neues Modal ohne bestehende Quellen → Schnellstart anzeigen
    if (!firstId && pickIntent?.kind === "first" && selectablePresets.length > 0) {
      setSourceCategoryTab("presets");
      return;
    }
    const first = visibleSourceCategories[0];
    if (first) setSourceCategoryTab(first);
  }, [open, step, sources, visibleSourceCategories, pickIntent, zoneCatalog, selectablePresets.length]);

  const slotNames = useMemo(
    () => sources.map((_, i) => `s${i}`),
    [sources],
  );

  const sourceNames = useMemo(() => uniqueSourceFormulaNames(sources.map((source) => {
    if (source.formulaName) return source.formulaName;
    const entry = catalogEntryById(ENTSOE_CATALOG, source.catalogId, source.zone);
    return entry ? getCatalogDisplayLabel(entry, locale, blobDisplayLabelByCatalogId?.[explorerSourceKey(source.catalogId, source.zone)]) : source.catalogId;
  })), [sources, locale, blobDisplayLabelByCatalogId]);

  const normalizedSourceFormula = useMemo(
    () => normalizeSourceFormula(sourceFormula, sourceNames),
    [sourceFormula, sourceNames],
  );

  const sourceFormulaErr = useMemo(() => {
    const f = normalizedSourceFormula.trim();
    if (!f) return null;
    return validateFormula(f, slotNames, locale);
  }, [normalizedSourceFormula, slotNames, locale]);

  const formulaTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const insertFormulaToken = useCallback((token: string) => {
    const el = formulaTextareaRef.current;
    if (!el) {
      setSourceFormula((prev) => (prev ? `${prev} ${token}` : token));
      return;
    }
    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? el.value.length;
    const next = `${el.value.slice(0, start)}${token}${el.value.slice(end)}`;
    setSourceFormula(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + token.length;
      el.setSelectionRange(pos, pos);
    });
  }, []);

  const takenForValidation = new Set(takenVariableNames);
  if (initial) takenForValidation.delete(initial.variableName);

  const nameErr =
    validateExplorerVariableName(variableName, locale) ??
    (takenForValidation.has(withoutLocalZonePrefix(variableName.trim())) ? t("validation.variableNameTaken") : null);

  const applyCatalogPick = useCallback(
    (catalogId: string) => {
      const entry = zoneCatalog.find((c) => c.id === catalogId);
      if (!entry) return;
      const pickedZone = sourcePickerZone;
      if (pickIntent?.kind === "replace") {
        setSourceFormula((formula) => sourceFormulaForEditing(normalizeSourceFormula(formula, sourceNames)));
      }

      setSources((prev) => {
        const intent = pickIntent;
        const stable = prev.map((source, index) => ({ ...source, formulaName: sourceNames[index] }));
        const existingNames = sourceNames.filter((_, index) => intent?.kind !== "replace" || index !== intent.index);
        const pickedName = getCatalogDisplayLabel(entry, locale, blobDisplayLabelByCatalogId?.[explorerSourceKey(catalogId, pickedZone)]);
        const formulaName = uniqueSourceFormulaNames([...existingNames, pickedName]).at(-1)!;
        const row = { catalogId, zone: pickedZone, pipeline: [] as ExplorerPipelineStep[], formulaName };
        if (intent?.kind === "replace") {
          const next = stable.slice();
          if (next[intent.index]) next[intent.index] = row;
          return next;
        }
        if (intent?.kind === "append") {
          if (prev.length >= EXPLORER_MAX_SOURCES_PER_VARIABLE) return prev;
          return [...stable, row];
        }
        return [row];
      });

      if (!initial && pickIntent?.kind === "first") {
        const base = suggestVariableNameFromCatalog(entry);
        setVariableName(uniqueVariableName(base, takenVariableNames));
      }

      setPickIntent(null);
      setStep("compose");
    },
    [pickIntent, initial, takenVariableNames, zoneCatalog, sourcePickerZone, sourceNames, locale, blobDisplayLabelByCatalogId],
  );

  const setPipelineForSource = useCallback((index: number, pipeline: ExplorerPipelineStep[]) => {
    setSources((prev) => {
      const next = prev.slice();
      const row = next[index];
      if (!row) return prev;
      next[index] = { ...row, pipeline };
      return next;
    });
  }, []);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (nameErr || sources.length === 0) return;
    if (
      !sources.every(
        (s) => s.catalogId && catalogEntryById(ENTSOE_CATALOG, s.catalogId, s.zone),
      )
    )
      return;
    if (sourceFormula.trim() && sourceFormulaErr) return;

    const vn = withoutLocalZonePrefix(variableName.trim());
    if (!vn) return;
    const firstEntry = catalogEntryById(ENTSOE_CATALOG, sources[0]!.catalogId, sources[0]!.zone);
    const displayName =
      firstEntry && sources.length === 1 && !sourceFormula.trim()
        ? buildVariableDisplayName(firstEntry, locale)
        : vn;
    const cfg: ExplorerSeriesConfig = {
      sources: sources.map((s, index) => ({
        catalogId: s.catalogId,
        zone: s.zone,
        formulaName: sourceNames[index],
        pipeline: s.pipeline.map((p) => ({
          operatorId: p.operatorId,
          params: { ...p.params },
        })),
      })),
      sourceFormula: sourceFormula.trim(),
      resultPipeline: resultPipeline.map(step => ({...step, params:{...step.params}})),
      variableName: vn,
      displayName,
      color: color.trim() || defaultColor,
    };
    onSave(cfg, initial?.variableName);
  };

  const openPicker = (intent: PickIntent) => {
    if (intent?.kind === "replace") {
      const existing = sources[intent.index];
      if (existing?.zone) setSourcePickerZone(existing.zone as SyncZoneCode);
    }
    setPickIntent(intent);
    setStep("select-source");
  };

  const removeSourceAt = (index: number) => {
    if (sources.length <= 1) return;
    setSources((prev) => {
      if (prev.length <= 1) return prev;
      const next = prev.filter((_, i) => i !== index);
      return next;
    });
    setSourceFormula((formula) => formulaAfterRemovingSource(formula, index, sourceNames));
    setEditingOperator(null);
  };

  const pickerDialogRef = useRef<HTMLDivElement | null>(null);
  const editorDialogRef = useRef<HTMLDivElement | null>(null);
  const backToComposeOrClose = () => {
    if (pickIntent?.kind === "first" && sources.length === 0) onClose();
    else {
      setPickIntent(null);
      setStep("compose");
    }
  };
  useModalFocus(pickerDialogRef, open && step === "select-source", () => {
    if (searchQuery) setSearchQuery("");
    else backToComposeOrClose();
  });
  useModalFocus(editorDialogRef, open && step === "compose", onClose);

  if (!open) return null;

  if (step === "select-source") {
    return (
      <div className="explorer-picker-backdrop" role="presentation" onMouseDown={(event) => {
        if (event.target === event.currentTarget) backToComposeOrClose();
      }}>
      <div
        ref={pickerDialogRef}
        tabIndex={-1}
        className="explorer-picker-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="explorer-source-picker-title"
      >
        <div className="explorer-picker-heading">
          <div>
            <h2 id="explorer-source-picker-title" className="text-[17px] font-semibold text-[var(--fg-strong)]">
              {t("explorer.selectDataSourceTitle")}
            </h2>
          </div>
          <button
            type="button"
            onClick={backToComposeOrClose}
            className="grid h-7 w-7 place-items-center rounded-[var(--radius-md)] text-[var(--fg-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--fg-strong)]"
            aria-label={t("common.close")}
          >
            <Icon name="close" size={20} strokeWidth={2} className="h-5 w-5" />
          </button>
        </div>

        <div className="explorer-picker-results">
          <CatalogGrid entries={zoneCatalog} locale={locale} zone={sourcePickerZone}
            blobDisplayLabelByCatalogId={blobDisplayLabelByCatalogId} onPick={applyCatalogPick} />
        </div>
      </div>
      </div>
    );
  }

  const sourcesValid = sources.length > 0 && sources.every((s) => s.catalogId);

  return (
    <div
      className="variable-editor-backdrop"
      role="presentation"
      onMouseDown={(ev) => {
        if (ev.target === ev.currentTarget) onClose();
      }}
    >
      <div
        ref={editorDialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="explorer-variable-editor-title"
        className="variable-editor"
      >
        <div className="variable-editor-header">
          <div className="variable-editor-heading">
            <span className="variable-editor-heading-icon"><Icon name="lineChart" size={20} /></span>
            <h2 id="explorer-variable-editor-title" className="text-[17px] font-semibold text-[var(--fg-strong)]">
              {initial ? t("explorer.editVariable") : t("explorer.addVariable")}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("common.close")}
            className="variable-editor-close"
          >
            <Icon name="close" size={16} strokeWidth={2} />
          </button>
        </div>

        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <div className="variable-editor-body">
            <section className="variable-editor-identity">
              <label className="variable-editor-name">
                <span className="variable-editor-field-label">{t("explorer.nameLabel")}:</span>
                <input
                  type="text"
                  data-modal-autofocus
                  aria-invalid={!!nameErr}
                  aria-describedby={nameErr ? "variable-name-error" : undefined}
                  value={variableName}
                  onChange={(e) => setVariableName(e.target.value)}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder={t("explorer.namePlaceholder")}
                  className="rounded-lg border border-neutral-200 bg-white px-2 py-2 font-mono text-sm text-neutral-900 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                />
              </label>
              {nameErr ? (
                <p id="variable-name-error" className="variable-editor-error" role="status">{nameErr}</p>
              ) : null}

              <div className="variable-editor-colors">
                <span className="variable-editor-field-label">{t("explorer.colorLabel")}:</span>
                <div className="variable-editor-palette" role="group" aria-label={t("explorer.colorLabel")}>
                  {EXPLORER_SERIES_PALETTE.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      title={hex}
                      aria-label={`${t("explorer.colorLabel")} ${hex}`}
                      aria-pressed={color.toLowerCase() === hex.toLowerCase()}
                      onClick={() => setColor(hex)}
                      className="variable-editor-swatch"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                  <div className="variable-editor-custom-color">
                    <label className="variable-editor-color-picker" title={t("explorer.colorLabel")}>
                      <span style={{ backgroundColor: color.match(/^#[0-9a-fA-F]{6}$/) ? color : "#6366f1" }} />
                      <input
                        type="color"
                        aria-label={t("explorer.colorLabel")}
                        value={color.match(/^#[0-9a-fA-F]{6}$/) ? color : "#6366f1"}
                        onChange={(e) => setColor(e.target.value)}
                      />
                    </label>
                    <input
                      type="text"
                      aria-label={t("explorer.hexLabel")}
                      value={color}
                      onChange={(e) => setColor(e.target.value)}
                      spellCheck={false}
                      placeholder="#15803d"
                      className="w-24 rounded border border-neutral-200 bg-white px-1.5 py-0.5 font-mono text-[11px] dark:border-neutral-700 dark:bg-neutral-950"
                    />
                  </div>
                </div>
              </div>
            </section>
            <section className="variable-editor-section">
              <div className="variable-editor-section-head">
                <span className="text-xs font-medium text-neutral-600 dark:text-neutral-300">
                  {t("explorer.dataSources", {
                    count: sources.length,
                    max: EXPLORER_MAX_SOURCES_PER_VARIABLE,
                  })}
                </span>
              </div>
              {sources.length === 0 ? (
                <button
                  type="button"
                  onClick={() => openPicker({ kind: "first" })}
                  className="w-full rounded-lg border border-dashed border-neutral-300 bg-neutral-50 py-8 text-sm text-neutral-600 hover:bg-neutral-100 dark:border-neutral-600 dark:bg-neutral-950 dark:text-neutral-400 dark:hover:bg-neutral-900"
                >
                  {t("explorer.selectDataSource")}
                </button>
              ) : (
                <ul className="variable-source-list">
                  {sources.map((src, si) => {
                    const entry = catalogEntryById(ENTSOE_CATALOG, src.catalogId, src.zone);
                    const catalogInfo = entry
                      ? getCatalogEntryInfo(entry.blobPath, locale, src.zone)
                      : null;
                    return (
                      <li key={`${si}-${src.catalogId}`}>
                        <SourceRow
                          slot={sourceFormulaLetter(si)}
                          showSlot={sources.length > 1 || !!sourceFormula.trim()}
                          catalogId={src.catalogId}
                          zone={src.zone}
                          pipeline={src.pipeline}
                          blobDisplayLabelByCatalogId={blobDisplayLabelByCatalogId}
                          catalogInfo={catalogInfo}
                          editingStepIndex={
                            editingOperator?.sourceIndex === si ? editingOperator.stepIndex : null
                          }
                          onEditingStepIndexChange={(stepIndex) =>
                            setEditingOperator(stepIndex === null ? null : { sourceIndex: si, stepIndex })
                          }
                          onChangeCatalog={() => openPicker({ kind: "replace", index: si })}
                          onChangePipeline={(steps) => setPipelineForSource(si, steps)}
                          onRemove={() => removeSourceAt(si)}
                          canRemove={sources.length > 1}
                        />
                      </li>
                    );
                  })}
                </ul>
              )}
              {sources.length > 0 && (
                <button
                  type="button"
                  onClick={() => openPicker({ kind: "append" })}
                  disabled={sources.length >= EXPLORER_MAX_SOURCES_PER_VARIABLE}
                  className="variable-editor-add-source"
                >
                  <Icon name="plus" size={16} />
                  {t("explorer.addSource")}
                </button>
              )}
            </section>

            {sources.length >= 2 || sourceFormula.trim() ? (
              <section className="variable-editor-section variable-editor-formula">
                <span className="text-xs font-medium text-neutral-600 dark:text-neutral-300">
                  {t("explorer.combinationMathjs")}
                </span>
                <textarea
                  ref={formulaTextareaRef}
                  aria-invalid={!!sourceFormula.trim() && !!sourceFormulaErr}
                  aria-label={t("explorer.combinationMathjs")}
                  value={sourceFormula}
                  onChange={(e) => setSourceFormula(e.target.value)}
                  rows={2}
                  spellCheck={false}
                  placeholder="a + b"
                  className="w-full rounded-lg border border-neutral-200 bg-white px-2 py-1.5 font-mono text-sm dark:border-neutral-700 dark:bg-neutral-950"
                />
                {sourceFormula.trim() && sourceFormulaErr ? (
                  <p className="text-[11px] text-amber-700 dark:text-amber-300" role="status">
                    {variablesInFormula(normalizedSourceFormula).some((name) => /^removed_s\d+$/.test(name))
                      ? t("explorer.removedSourceFormulaHint" as TranslationKey)
                      : sourceFormulaErr}
                  </p>
                ) : sourceFormula.trim() ? (
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-400">{t("explorer.formulaValid")}</p>
                ) : null}
                <ul className="variable-formula-references">
                  {sources.map((src, i) => {
                    const letter = sourceFormulaLetter(i);
                    const name = sourceNames[i]!;
                    const active = variablesInFormula(normalizedSourceFormula).includes(`s${i}`);
                    const entry = catalogEntryById(ENTSOE_CATALOG, src.catalogId, src.zone);
                    return (
                      <li key={i} data-active={active}>
                        <button type="button" onClick={() => insertFormulaToken(letter)} aria-label={`${t("explorer.formulaEditorAria")}: ${letter}`}>
                          <code>{letter}</code>
                        </button>
                        <span aria-hidden="true">=</span>
                        <button type="button" onClick={() => insertFormulaToken(sourceFormulaNameToken(name))} aria-label={`${t("explorer.formulaEditorAria")}: ${name}`}>
                          {name}
                        </button>
                        {entry ? <span>{entry.unit}</span> : null}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ) : null}
            {sources.length > 0 && (
              <section className="variable-editor-section">
                <span className="text-xs font-medium text-neutral-600 dark:text-neutral-300">Operatoren auf das Ergebnis</span>
                <p className="text-xs text-[var(--fg-muted)]">Wird nach dem Verrechnen der Quellen mit mathjs angewendet.</p>
                <button type="button" className="variable-source-add-operator" onClick={() => {
                  const op=getOperatorById("rolling_mean")!;
                  setResultPipeline([...resultPipeline,{operatorId:op.id,params:defaultParamValues(op)}]);
                  setEditingResultStep(resultPipeline.length);
                }}><Icon name="plus" size={14} />{t("explorer.addOperator")}</button>
                <div className="variable-source-pipeline">
                  {resultPipeline.map((step,index)=><OperatorChip key={index} step={step} allowBlockSlope={index===0}
                    editing={editingResultStep===index} onStartEdit={()=>setEditingResultStep(index)} onCancelEdit={()=>setEditingResultStep(null)}
                    onChange={next=>setResultPipeline(resultPipeline.map((value,i)=>i===index?next:value))}
                    onRemove={()=>{setResultPipeline(resultPipeline.filter((_,i)=>i!==index));setEditingResultStep(null);}} />)}
                </div>
              </section>
            )}
          </div>

          <div className="variable-editor-footer">
            <button
              type="button"
              onClick={onClose}
              className="variable-editor-secondary"
            >
              {t("common.cancel")}
            </button>
            <button
              type="submit"
              disabled={
                !sourcesValid ||
                !!nameErr ||
                (!!sourceFormula.trim() && !!sourceFormulaErr)
              }
              className="variable-editor-primary"
            >
              {initial ? t("explorer.apply") : t("explorer.add")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ── Preset-Raster ────────────────────────────────────────────────────────────

function PresetGrid({
  presets,
  zoneCatalog,
  pickerZone,
  takenVariableNames,
  onSelect,
}: {
  presets: ExplorerPreset[];
  zoneCatalog: CatalogEntry[];
  pickerZone: string;
  takenVariableNames: ReadonlySet<string>;
  onSelect: (preset: ExplorerPreset) => void;
}) {
  const t = useTranslations();
  const { locale } = useLocale();
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
      {presets.map((p) => {
        const preset = localizedExplorerPreset(p, locale);
        const capacityAvailable = takenVariableNames.size + (preset.seriesGroups?.length ?? 1) <= EXPLORER_MAX_SERIES;
        const available = capacityAvailable && preset.catalogIds.every((id) =>
          zoneCatalog.some((c) => c.id === catalogIdForZone(id, pickerZone)),
        );
        return (
          <button
            key={preset.id}
            type="button"
            disabled={!available}
            title={!capacityAvailable ? t("explorer.maxSeriesReached") : undefined}
            onClick={() => onSelect(preset)}
            className="flex flex-col items-start gap-1.5 rounded-xl border border-neutral-200 bg-white p-4 text-left shadow-sm transition-all hover:border-neutral-300 hover:shadow-md disabled:opacity-40 dark:border-neutral-800 dark:bg-neutral-900 dark:hover:border-neutral-700"
          >
            <span className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
              {preset.label}
            </span>
            <span className="text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400">
              {preset.description}
            </span>
            <span className="mt-1 text-[10px] font-medium text-neutral-400 dark:text-neutral-500">
              {preset.catalogIds.length === 1
                ? t("explorer.presetSourceOne")
                : t("explorer.presetSourcesMany", { count: preset.catalogIds.length })}
            </span>
          </button>
        );
      })}
    </div>
  );
}

// ── Katalog-Raster mit Gruppen-Überschriften ──────────────────────────────────

function CatalogGrid({
  entries,
  locale,
  zone,
  blobDisplayLabelByCatalogId,
  onPick,
}: {
  entries: readonly CatalogEntry[];
  locale: import("@/lib/i18n/locales").SupportedLocale;
  zone: string;
  blobDisplayLabelByCatalogId?: Record<string, string>;
  onPick: (catalogId: string) => void;
}) {
  const t = useTranslations();
  // Einträge nach Gruppe ordnen (preserviert die Reihenfolge im Katalog)
  const grouped = useMemo(() => {
    const sections: { group: string | null; entries: CatalogEntry[] }[] = [];
    let currentGroup: string | null = undefined as unknown as string | null;
    for (const entry of entries) {
      const g = entry.group ?? null;
      if (g !== currentGroup) {
        sections.push({ group: g, entries: [entry] });
        currentGroup = g;
      } else {
        sections[sections.length - 1]!.entries.push(entry);
      }
    }
    return sections;
  }, [entries]);

  return (
    <div className="explorer-catalog-list">
      {grouped.map((section, si) => section.group === "Leistungsharmonische" ? (
        <details key={section.group} className="mx-3 mb-2">
          <summary className="cursor-pointer py-3 text-sm font-medium">Leistungsharmonische · H0–H50</summary>
          <CatalogGrid entries={section.entries.map(entry => ({ ...entry, group: undefined }))}
            locale={locale} zone={zone} blobDisplayLabelByCatalogId={blobDisplayLabelByCatalogId} onPick={onPick} />
        </details>
      ) : (
        <section key={`${section.group ?? "ungrouped"}-${si}`}>
          {section.group ? (
            <h3 className="explorer-catalog-group">
              {section.group}
            </h3>
          ) : null}
          <div>
            {section.entries.map((c) => {
              const catalogInfo = getCatalogEntryInfo(c.blobPath, locale, zone);
              const descriptionPrefix = catalogInfo ? catalogDescriptionTemplate(locale, zone, catalogInfo.source) : "";
              const description = catalogInfo?.description.startsWith(descriptionPrefix)
                ? catalogInfo.description.slice(descriptionPrefix.length).trim()
                : catalogInfo?.description;
              const displayLabel = getCatalogDisplayLabel(
                c,
                locale,
                blobDisplayLabelByCatalogId?.[explorerSourceKey(c.id, zone)] ??
                  getEntsoeTitleForBlobPath(c.blobPath),
              );
              return (
                <div key={c.id} className="explorer-catalog-row">
                  <button
                    type="button"
                    onClick={() => onPick(c.id)}
                    className="explorer-catalog-pick"
                    aria-label={`${t("explorer.selectSource")}: ${displayLabel}`}
                  >
                    <span className="explorer-catalog-meaning">
                      <span className="explorer-catalog-name">{displayLabel}</span>
                      {description ? (
                        <span className="explorer-catalog-description">{description}</span>
                      ) : null}
                      <span className="explorer-catalog-meta">
                        {c.unit || "—"}{catalogInfo ? ` · ${sourceProviderLabel(catalogInfo)}` : ""}
                      </span>
                    </span>
                    <span className="explorer-catalog-select" aria-hidden="true"><Icon name="plus" size={15} /></span>
                  </button>
                  {catalogInfo ? (
                    <div className="explorer-catalog-info">
                      <InfoTooltip info={catalogInfo} note={`${t("explorer.catalogColumnUnit")}: ${c.unit || "—"}`} size="compact" placement="below-end" popoverClassName="explorer-source-tooltip" />
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
