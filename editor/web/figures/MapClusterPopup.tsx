"use client";

import "@/lib/i18n/ns/figures";

import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode, type WheelEvent } from "react";

import { getPsrColor } from "@/lib/generation-source-colors";
import { formatDetailRow } from "@/lib/mastr-detail-display";
import Icon from "@/components/ui/Icon";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";

import "@/styles/map-popup.css";
import { EnergyIcon, MI } from "./map-popup-icons";
import {
  buildMapClusterPopupModel,
  clusterUnitsToCsv,
  fmtMapCoords,
  fmtMapDate,
  fmtMapIbnRange,
  fmtMapKw,
  mastrUnitHref,
  popupExtraMastrKeys,
  unitPreviewFacts,
  type MapClusterFirestoreRow,
  type MapClusterPopupModel,
  type MapClusterUnitRow,
} from "./map-cluster-popup-model";

const COLLAPSED_TABLE_ROWS = 4;

function stopMapWheel(e: WheelEvent<HTMLDivElement>) {
  e.stopPropagation();
}

function energyIconClass(iconKey: string): string {
  const extra = ["wind", "bio", "hydro", "combustion", "nuclear", "storage", "gsgk"].includes(iconKey)
    ? ` ${iconKey}`
    : "";
  return `energy-icon${extra}`;
}

function HeaderActions({ onClose, closeLabel }: { onClose: () => void; closeLabel: string }) {
  return (
    <div className="pop-head-actions">
      <button type="button" className="pop-icon-btn" title={closeLabel} aria-label={closeLabel} onClick={onClose}>
        <Icon name="close" size={14} />
      </button>
    </div>
  );
}

function PopHeader({
  c,
  onClose,
  onBack,
  t,
}: {
  c: MapClusterPopupModel;
  onClose: () => void;
  onBack?: () => void;
  t: ReturnType<typeof useTranslations>;
}) {
  const closeLabel = t("figures.close");
  const accent = c.energyTypeKey === "nuclear" ? getPsrColor("B14")
    : ["combustion_gas", "gas"].includes(c.energyTypeKey) ? getPsrColor("B04") : null;
  return (
    <div className="pop-head">
      <div className={energyIconClass(c.iconKey)} style={accent ? { color: accent, backgroundColor: `${accent}24` } : undefined}>
        <EnergyIcon k={c.iconKey} />
      </div>
      <div className="pop-title-block">
        {onBack ? (
          <button type="button" className="pop-back-btn" onClick={onBack}>
            <Icon name="chevron" size={14} className="rotate-180" />
            {t("figures.back")}
          </button>
        ) : (
          <span className="pop-eyebrow">
            {c.energyTypeLabel} ·{" "}
            {c.unitCount === 1
              ? t("figures.singlePlant")
              : t("figures.clusterPlants", { count: c.unitCount })}
          </span>
        )}
        <h3 className="pop-title">{c.title}</h3>
        {!onBack ? (
          <div className="pop-subtitle">
            <span>
              {c.ortsteil || (!c.bundesland ? "\u00a0" : "")}
              {c.bundesland ? (c.ortsteil ? ", " : "") + c.bundesland : ""}
            </span>
          </div>
        ) : null}
      </div>
      <HeaderActions onClose={onClose} closeLabel={closeLabel} />
    </div>
  );
}

function HeroNennleistung({
  c,
  withIbn = true,
  t,
  locale,
}: {
  c: MapClusterPopupModel;
  withIbn?: boolean;
  t: ReturnType<typeof useTranslations>;
  locale: ReturnType<typeof useLocale>["locale"];
}) {
  const f = fmtMapKw(c.nennleistungKw, locale);
  return (
    <div className="pop-hero1">
      <div>
        <div className="l">{t("figures.ratedCapacity")}</div>
        <div className="v">
          {f.value}
          <span className="u">{f.unit}</span>
        </div>
      </div>
      {withIbn && c.ibnRange ? (
        <div className="meta">
          <div>{t("figures.commissioning")}</div>
          <div>
            <b>{fmtMapIbnRange(c.ibnRange, locale)}</b>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function UnitsTable({
  units,
  onSelectUnit,
  t,
  locale,
}: {
  units: MapClusterUnitRow[];
  onSelectUnit: (unit: MapClusterUnitRow) => void;
  t: ReturnType<typeof useTranslations>;
  locale: ReturnType<typeof useLocale>["locale"];
}) {
  const dash = t("figures.emDash");
  return (
    <table className="units-table">
      <thead>
        <tr>
          <th>{t("figures.tableName")}</th>
          <th>{t("figures.tableLocation")}</th>
          <th className="num">{t("figures.tablePower")}</th>
          <th className="num">{t("figures.tableIbn")}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        {units.map((u) => {
          const f = fmtMapKw(u.nettoKw, locale);
          const ibn = u.inbetriebnahme ? u.inbetriebnahme.slice(0, 7) : dash;
          return (
            <tr
              key={u.unitId}
              className="expandable"
              title={u.name}
              onClick={() => onSelectUnit(u)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectUnit(u);
                }
              }}
              tabIndex={0}
              role="button"
            >
              <td>{u.name}</td>
              <td>
                <span className="lage-pill">{u.lage}</span>
              </td>
              <td className="num">
                {f.value}{" "}
                <span style={{ color: "var(--n-500)", fontFamily: "var(--font-sans)", fontSize: 10 }}>{f.unit}</span>
              </td>
              <td className="num" style={{ color: "var(--n-600)", fontSize: 11 }}>
                {ibn}
              </td>
              <td className="actions">
                <button type="button" title={t("figures.tableDetails")} tabIndex={-1} aria-hidden>
                  {MI.chev()}
                </button>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function PopupV1Section({
  c,
  units,
  onSelectUnit,
  t,
  locale,
}: {
  c: MapClusterPopupModel;
  units: MapClusterUnitRow[];
  onSelectUnit: (unit: MapClusterUnitRow) => void;
  t: ReturnType<typeof useTranslations>;
  locale: ReturnType<typeof useLocale>["locale"];
}) {
  return (
    <>
      <HeroNennleistung c={c} t={t} locale={locale} />
      <div className="pop-section" style={{ paddingTop: 10 }}>
        <div className="pop-section-head">
          <span className="l">{t("figures.units")}</span>
          <span className="r">{t("figures.mastrSource")}</span>
        </div>
        <UnitsTable units={units} onSelectUnit={onSelectUnit} t={t} locale={locale} />
      </div>
    </>
  );
}

function PopupManySection({
  c,
  units,
  totalUnits,
  onSelectUnit,
  t,
  locale,
}: {
  c: MapClusterPopupModel;
  units: MapClusterUnitRow[];
  totalUnits: number;
  onSelectUnit: (unit: MapClusterUnitRow) => void;
  t: ReturnType<typeof useTranslations>;
  locale: ReturnType<typeof useLocale>["locale"];
}) {
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? units : units.slice(0, COLLAPSED_TABLE_ROWS);
  const hiddenCount = totalUnits - COLLAPSED_TABLE_ROWS;

  return (
    <>
      <HeroNennleistung c={c} t={t} locale={locale} />
      <div className="pop-section" style={{ paddingTop: 8 }}>
        <div className="pop-section-head">
          <span className="l">{t("figures.units")}</span>
          <span
            className="r"
            style={{
              display: "inline-flex",
              gap: 8,
              alignItems: "center",
              fontFamily: "var(--font-mono)",
            }}
          >
            <span style={{ color: "var(--n-500)" }}>
              {t("figures.unitsRange", {
                visible: Math.min(COLLAPSED_TABLE_ROWS, totalUnits),
                total: totalUnits,
              })}
            </span>
          </span>
        </div>
        <UnitsTable units={visible} onSelectUnit={onSelectUnit} t={t} locale={locale} />
        {!expanded && hiddenCount > 0 ? (
          <div style={{ padding: "8px 0 0", textAlign: "center", fontSize: 11.5, color: "var(--n-600)" }}>
            <button
              type="button"
              style={{
                color: "var(--n-900)",
                fontWeight: 500,
                textDecoration: "underline",
                textUnderlineOffset: 3,
                cursor: "pointer",
                background: "none",
                border: 0,
                font: "inherit",
              }}
              onClick={() => setExpanded(true)}
            >
              {t("figures.showMoreUnits", { count: hiddenCount })}
            </button>
          </div>
        ) : null}
      </div>
    </>
  );
}

function UnitFactsGrid({ facts }: { facts: { label: string; value: string; mono?: boolean }[] }) {
  if (!facts.length) return null;
  return (
    <dl className="facts-grid">
      {facts.map(({ label, value, mono }, i) => (
        <Fragment key={`${label}-${i}`}>
          <dt>{label}</dt>
          <dd className={mono ? "mono" : undefined}>{value}</dd>
        </Fragment>
      ))}
    </dl>
  );
}

function MastrFieldsExpand({
  data,
  excludeKeys,
  t,
}: {
  data: Record<string, unknown>;
  excludeKeys: string[];
  t: ReturnType<typeof useTranslations>;
}) {
  const { locale } = useLocale();
  const [expanded, setExpanded] = useState(false);
  const extraKeys = useMemo(() => popupExtraMastrKeys(data, excludeKeys), [data, excludeKeys]);
  if (extraKeys.length === 0) return null;

  return (
    <div className="mastr-fields-expand">
      {expanded ? (
        <dl className="facts-grid">
          {extraKeys.map((k) => {
            const row = formatDetailRow(k, data[k], "firestore", locale);
            return (
              <Fragment key={k}>
                <dt>{row.label}</dt>
                <dd className={k === "mastrNummer" || k.endsWith("MastrNummer") ? "mono" : undefined}>
                  {row.value}
                  {row.hint ? (
                    <span className="mastr-field-hint">{row.hint}</span>
                  ) : null}
                </dd>
              </Fragment>
            );
          })}
        </dl>
      ) : null}
      <button type="button" className="mastr-fields-toggle" onClick={() => setExpanded((e) => !e)}>
        {expanded ? (
          t("figures.fewerMastrFields")
        ) : (
          <>
            + <span className="mono">{extraKeys.length}</span> {t("figures.moreMastrFieldsSuffix")}
          </>
        )}
      </button>
    </div>
  );
}

function UnitFactsSection({
  unit,
  t,
  locale,
}: {
  unit: MapClusterUnitRow;
  t: ReturnType<typeof useTranslations>;
  locale: ReturnType<typeof useLocale>["locale"];
}) {
  const f = fmtMapKw(unit.nettoKw, locale);
  const preview = useMemo(() => unitPreviewFacts(unit, "detail", locale), [unit, locale]);
  return (
    <>
      <div className="pop-hero1">
        <div>
          <div className="l">{t("figures.ratedCapacity")}</div>
          <div className="v">
            {f.value}
            <span className="u">{f.unit}</span>
          </div>
        </div>
        <div className="meta">
          <div>{t("figures.commissioning")}</div>
          <div>
            <b>{fmtMapDate(unit.inbetriebnahme, locale)}</b>
          </div>
        </div>
      </div>
      <div className="pop-section" style={{ paddingTop: 10 }}>
        <UnitFactsGrid facts={preview.facts} />
        {unit.rawData ? (
          <MastrFieldsExpand data={unit.rawData} excludeKeys={preview.shownKeys} t={t} />
        ) : null}
        {unit.loadErr ? (
          <p style={{ marginTop: 10, fontSize: 11, color: "var(--red-600)" }}>{unit.loadErr}</p>
        ) : null}
      </div>
    </>
  );
}

function PopupSingleSection({
  c,
  unit,
  onOpenDetail,
  t,
  locale,
}: {
  c: MapClusterPopupModel;
  unit: MapClusterUnitRow | undefined;
  onOpenDetail: () => void;
  t: ReturnType<typeof useTranslations>;
  locale: ReturnType<typeof useLocale>["locale"];
}) {
  const preview = useMemo(
    () => (unit ? unitPreviewFacts(unit, "single", locale) : { facts: [], shownKeys: [] }),
    [unit, locale],
  );
  return (
    <>
      <HeroNennleistung c={c} withIbn={false} t={t} locale={locale} />
      <div className="pop-section" style={{ paddingTop: 10 }}>
        <UnitFactsGrid facts={preview.facts} />
        {unit?.rawData ? (
          <MastrFieldsExpand data={unit.rawData} excludeKeys={preview.shownKeys} t={t} />
        ) : null}
        <div style={{ marginTop: 12 }}>
          <button type="button" className="btn-primary" onClick={onOpenDetail}>
            {t("figures.detailsAndGeneration")}
          </button>
        </div>
      </div>
    </>
  );
}

function PopFooterV1({
  onCopyCoords,
  onDownloadCsv,
  mastrNr,
  t,
}: {
  onCopyCoords: () => void;
  onDownloadCsv: () => void;
  mastrNr: string;
  t: ReturnType<typeof useTranslations>;
}) {
  return (
    <div className="pop-foot">
      <button type="button" className="btn-ghost" onClick={() => void onCopyCoords()}>
        {MI.copy()} {t("figures.coordinates")}
      </button>
      <button type="button" className="btn-ghost" onClick={onDownloadCsv}>
        {MI.download()} {t("figures.csv")}
      </button>
      <span className="grow" />
      {mastrNr ? (
        <a href={mastrUnitHref(mastrNr)} target="_blank" rel="noopener noreferrer" className="btn-primary">
          {MI.external()} {t("figures.mastr")}
        </a>
      ) : (
        <button type="button" className="btn-primary">
          {MI.external()} {t("figures.mastr")}
        </button>
      )}
    </div>
  );
}

function PopFooterCompact({
  onDownloadCsv,
  mastrNr,
  t,
}: {
  onDownloadCsv: () => void;
  mastrNr: string;
  t: ReturnType<typeof useTranslations>;
}) {
  return (
    <div className="pop-foot">
      <button type="button" className="btn-ghost" onClick={onDownloadCsv}>
        {MI.download()} {t("figures.csv")}
      </button>
      <span className="grow" />
      {mastrNr ? (
        <a href={mastrUnitHref(mastrNr)} target="_blank" rel="noopener noreferrer" className="btn-primary">
          {MI.external()} {t("figures.mastr")}
        </a>
      ) : (
        <button type="button" className="btn-primary">
          {MI.external()} {t("figures.mastr")}
        </button>
      )}
    </div>
  );
}

function UnitDetailFooter({ mastrNr, t }: { mastrNr: string; t: ReturnType<typeof useTranslations> }) {
  return (
    <div className="pop-foot">
      <span className="grow" />
      {mastrNr ? (
        <a href={mastrUnitHref(mastrNr)} target="_blank" rel="noopener noreferrer" className="btn-primary">
          {MI.external()} {t("figures.mastr")}
        </a>
      ) : null}
    </div>
  );
}

export type MapClusterPopupProps = {
  properties: Record<string, unknown>;
  lngLat: [number, number];
  isCluster: boolean;
  firestoreDetail: Record<string, unknown> | null;
  firestoreClusterRows: MapClusterFirestoreRow[] | null;
  firestoreLoading: boolean;
  firestoreErr: string | null;
  firestoreClusterTruncated: boolean;
  hasFirebaseConfig: boolean;
  onClose: () => void;
  /** Inhalt der Einheiten-Detailansicht (ENTSO-E, Ausfälle, …). */
  renderUnitDetail?: (unit: MapClusterUnitRow) => ReactNode;
  extraSections?: ReactNode;
  /** Header und Leistung an derselben Position wie in der Detailansicht. */
  compact?: boolean;
  /** Auswertungsmetriken bleiben in Vorschau und Detailansicht an derselben Stelle. */
  summaryMetrics?: { label: string; value: string }[];
};

export function MapClusterPopup({
  properties,
  lngLat,
  isCluster,
  firestoreDetail,
  firestoreClusterRows,
  onClose,
  renderUnitDetail,
  extraSections,
  compact = false,
  summaryMetrics = [],
}: MapClusterPopupProps) {
  const t = useTranslations();
  const { locale } = useLocale();
  const [selectedUnit, setSelectedUnit] = useState<MapClusterUnitRow | null>(null);
  const popRef = useRef<HTMLDivElement>(null);

  // Pinch-to-zoom: Wenn 2+ Finger auf dem Popup landen, pointer-events kurz
  // deaktivieren, damit nachfolgende Pinch-Gesten die Karte darunter erreichen.
  useEffect(() => {
    const el = popRef.current;
    if (!el) return;
    const onTouchStart = (e: globalThis.TouchEvent) => {
      if (e.touches.length < 2) return;
      el.style.pointerEvents = "none";
      const restore = () => {
        el.style.pointerEvents = "";
      };
      document.addEventListener("touchend", restore, { once: true });
      document.addEventListener("touchcancel", restore, { once: true });
    };
    el.addEventListener("touchstart", onTouchStart, { passive: true });
    return () => el.removeEventListener("touchstart", onTouchStart);
  }, []);

  useEffect(() => {
    setSelectedUnit(null);
  }, [properties.id, isCluster]);

  const model = useMemo(
    () =>
      buildMapClusterPopupModel({
        properties,
        lngLat,
        isCluster,
        firestoreDetail,
        firestoreClusterRows,
        locale,
      }),
    [properties, lngLat, isCluster, firestoreDetail, firestoreClusterRows, locale],
  );

  const primaryMastrNr = model.units.find((u) => u.mastrNr)?.mastrNr ?? "";
  const singleUnit = model.units[0];
  const isSingle = !model.isCluster || model.unitCount <= 1;
  const isMany = !isSingle && model.unitCount > COLLAPSED_TABLE_ROWS;
  const popWidth = isMany ? 420 : isSingle ? 360 : 380;

  const activeUnit = selectedUnit;

  const onCopyCoords = async () => {
    try {
      await navigator.clipboard.writeText(fmtMapCoords(model.coords.lat, model.coords.lon));
    } catch {
      /* ignore */
    }
  };

  const onDownloadCsv = () => {
    const blob = new Blob([clusterUnitsToCsv(model, locale)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `mastr-cluster-${model.title.replace(/\s+/g, "-").slice(0, 40)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const headerModel = activeUnit
    ? { ...model, title: activeUnit.name || model.title }
    : isSingle
      ? { ...model, title: singleUnit?.name || model.title }
      : model;

  const openUnitDetail = (unit: MapClusterUnitRow) => setSelectedUnit(unit);
  const closeUnitDetail = () => setSelectedUnit(null);

  return (
    <div className={`map-popup-mount${compact ? " map-popup-preview" : ""}`}>
      <div ref={popRef} className="pop" style={{ width: "100%", maxWidth: popWidth }}>
        <PopHeader
          c={headerModel}
          onClose={onClose}
          onBack={activeUnit ? closeUnitDetail : undefined}
          t={t}
        />
        {summaryMetrics.length > 0 ? (
          <dl className="pop-summary-metrics">
            {summaryMetrics.map(({ label, value }) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        {compact ? (
          <HeroNennleistung c={model} withIbn={false} t={t} locale={locale} />
        ) : activeUnit ? (
          <>
            <div className="pop-detail-layer">
              <div className="pop-detail-scroll" onWheel={stopMapWheel}>
                <UnitFactsSection unit={activeUnit} t={t} locale={locale} />
                {renderUnitDetail?.(activeUnit)}
              </div>
            </div>
            <UnitDetailFooter mastrNr={activeUnit.mastrNr || primaryMastrNr} t={t} />
          </>
        ) : (
          <>
            <div className="pop-body-scroll" onWheel={stopMapWheel}>
              {isSingle ? (
                <PopupSingleSection
                  c={model}
                  unit={singleUnit}
                  onOpenDetail={() => singleUnit && openUnitDetail(singleUnit)}
                  t={t}
                  locale={locale}
                />
              ) : isMany ? (
                <PopupManySection
                  c={model}
                  units={model.units}
                  totalUnits={model.unitCount}
                  onSelectUnit={openUnitDetail}
                  t={t}
                  locale={locale}
                />
              ) : (
                <PopupV1Section c={model} units={model.units} onSelectUnit={openUnitDetail} t={t} locale={locale} />
              )}
              {extraSections}
            </div>
            {isSingle || isMany ? (
              <PopFooterCompact onDownloadCsv={onDownloadCsv} mastrNr={primaryMastrNr} t={t} />
            ) : (
              <PopFooterV1
                onCopyCoords={onCopyCoords}
                onDownloadCsv={onDownloadCsv}
                mastrNr={primaryMastrNr}
                t={t}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}
