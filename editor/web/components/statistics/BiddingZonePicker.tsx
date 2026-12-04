"use client";
import "@/lib/i18n/ns/statistics";

import { useId, useLayoutEffect, useMemo, useRef, useState } from "react";

import Icon from "@/components/ui/Icon";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";
import {
  formatZoneCode,
  sortedSyncZones,
  SYNC_ZONE_CODES,
  zoneLabel,
  ZONE_PICKER_GROUP_ORDER,
  zonePickerGroup,
  type SyncZoneCode,
  type ZonePickerGroupId,
} from "@/lib/zone-labels";
import { useZone } from "@/lib/zone/zone-context";

type Props = {
  className?: string;
  /** Control-Card: Breite = breiteste Zonenauswahl (nicht feste 18rem). */
  fitToWidestZone?: boolean;
};

function ZonePickerValue({
  zoneCode,
  zoneName,
}: {
  zoneCode: string;
  zoneName: string;
}) {
  return (
    <span className="stats-zone-picker-trigger-value">
      <span className="stats-zone-picker-code">{zoneCode}</span>
      <span className="stats-zone-picker-label">{zoneName}</span>
    </span>
  );
}

export default function BiddingZonePicker({ className = "", fitToWidestZone = false }: Props) {
  const { zone, setZone } = useZone();
  const { locale } = useLocale();
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  const closeMenu = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  const zones = useMemo(() => sortedSyncZones(locale), [locale]);
  const q = query.trim().toLowerCase();

  const grouped = useMemo(() => {
    const matches = (z: SyncZoneCode) => {
      if (!q) return true;
      const code = formatZoneCode(z, locale).toLowerCase();
      const name = zoneLabel(z, locale).toLowerCase();
      return code.includes(q) || name.includes(q);
    };

    const buckets = new Map<ZonePickerGroupId, SyncZoneCode[]>();
    for (const id of ZONE_PICKER_GROUP_ORDER) buckets.set(id, []);
    for (const z of zones) {
      if (!matches(z)) continue;
      buckets.get(zonePickerGroup(z))!.push(z);
    }
    return ZONE_PICKER_GROUP_ORDER
      .map((id) => ({ id, zones: buckets.get(id) ?? [] }))
      .filter((g) => g.zones.length > 0);
  }, [zones, q, locale]);

  const groupLabel = (id: ZonePickerGroupId) => t(`statistics.zoneGroup.${id}` as "statistics.zoneGroup.dach");

  // Only the active language: other languages' names are not loaded in the browser, so measuring
  // them made the server HTML differ from the first client render and broke hydration.
  const zoneMeasureRows = useMemo(
    () => (SYNC_ZONE_CODES as readonly SyncZoneCode[]).map((z) => ({ zone: z, locale })),
    [locale],
  );

  const measureRowRef = useRef<HTMLDivElement>(null);
  const [fitWidth, setFitWidth] = useState<number | undefined>();

  useLayoutEffect(() => {
    if (!fitToWidestZone) {
      setFitWidth(undefined);
      return;
    }

    const row = measureRowRef.current;
    if (!row) return;

    const measure = () => {
      let max = 0;
      row.querySelectorAll<HTMLElement>("[data-zone-measure]").forEach((el) => {
        max = Math.max(max, el.offsetWidth, el.scrollWidth);
      });
      setFitWidth(max > 0 ? Math.ceil(max) + 10 : undefined);
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(row);
    return () => ro.disconnect();
  }, [fitToWidestZone, zoneMeasureRows]);

  const pickerStyle =
    fitWidth != null
      ? { width: fitWidth, maxWidth: fitWidth, minWidth: 0 }
      : undefined;

  const zoneCode = formatZoneCode(zone, locale);
  const zoneName = zoneLabel(zone, locale);

  const menu = open ? (
    <>
      <button
        type="button"
        className="stats-filter-control-backdrop"
        aria-label={t("common.close")}
        onClick={closeMenu}
      />
      <div
        id={menuId}
        className="stats-filter-control-menu stats-zone-picker-menu"
        role="dialog"
        aria-label={t("statistics.biddingZone")}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            closeMenu();
          }
        }}
      >
        <div className="stats-zone-picker-search">
          <Icon name="search" size={13} className="stats-zone-picker-search-icon" />
          <input
            type="search"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("statistics.zonePickerSearch")}
            aria-label={t("statistics.zonePickerSearch")}
            className="stats-zone-picker-search-input"
          />
        </div>
        <div className="stats-zone-picker-list">
          {grouped.length === 0 ? (
            <p className="stats-zone-picker-group-label" role="status">{t("statistics.cmdNoResults")}</p>
          ) : null}
          {grouped.map((group) => (
            <div key={group.id}>
              <div className="stats-zone-picker-group-label">{groupLabel(group.id)}</div>
              {group.zones.map((z) => {
                const selected = z === zone;
                return (
                  <button
                    key={z}
                    type="button"
                    aria-pressed={selected}
                    className={`stats-zone-picker-item${selected ? " stats-zone-picker-item--active" : ""}`}
                    onClick={() => {
                      setZone(z);
                      closeMenu();
                      setQuery("");
                    }}
                  >
                    <span className="stats-zone-picker-item-code">{formatZoneCode(z, locale)}</span>
                    <span className="stats-zone-picker-item-name">{zoneLabel(z, locale)}</span>
                    {selected ? (
                      <span className="pm-zone-check" aria-hidden="true">✓</span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </>
  ) : null;

  if (fitToWidestZone) {
    return (
      <>
        <div ref={measureRowRef} className="stats-zone-width-measure" aria-hidden>
          {zoneMeasureRows.map(({ zone: z, locale: measureLocale }) => (
            <span
              key={`${z}-${measureLocale}`}
              data-zone-measure
              className="mode-tabs mode-tabs-sm explorer-datetime-pill stats-zone-picker-pill"
            >
              <span
                className="explorer-datetime-input stats-zone-picker-trigger stats-zone-picker-trigger--select stats-zone-width-measure-trigger"
              >
                <ZonePickerValue
                  zoneCode={formatZoneCode(z, measureLocale)}
                  zoneName={zoneLabel(z, measureLocale)}
                />
              </span>
            </span>
          ))}
        </div>
        <div
          className={`stats-filter-control stats-zone-picker stats-zone-picker--fit-width stats-zone-picker--explorer${className ? ` ${className}` : ""}`}
          style={pickerStyle}
        >
          <div className="mode-tabs mode-tabs-sm explorer-datetime-pill stats-zone-picker-pill">
            <button
              ref={triggerRef}
              type="button"
              className={`stats-zone-picker-trigger explorer-datetime-input stats-zone-picker-trigger--select${open ? " stats-zone-picker-trigger--open" : ""}`}
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              aria-haspopup="dialog"
              aria-controls={open ? menuId : undefined}
            >
              <ZonePickerValue zoneCode={zoneCode} zoneName={zoneName} />
            </button>
          </div>
          {menu}
        </div>
      </>
    );
  }

  return (
    <div className={`stats-filter-control stats-zone-picker${className ? ` ${className}` : ""}`}>
      <button
        ref={triggerRef}
        type="button"
        className={`stats-filter-control-trigger${open ? " stats-filter-control-trigger--open" : ""}`}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls={open ? menuId : undefined}
      >
        <span className="stats-filter-control-eyebrow">{t("statistics.biddingZone")}</span>
        <span className="stats-filter-control-value">
          <span className="stats-filter-control-code">{zoneCode}</span>
          <span className="stats-filter-control-main stats-zone-picker-name">{zoneName}</span>
          <Icon name="chevron" size={11} className="stats-filter-control-chevron" />
        </span>
      </button>
      {menu}
    </div>
  );
}
