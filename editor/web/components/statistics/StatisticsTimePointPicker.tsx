"use client";
import "@/lib/i18n/ns/statistics";

import { useId, useMemo, useRef, useState } from "react";

import Icon from "@/components/ui/Icon";
import { formatLocalDateTimeShort } from "@/lib/i18n/format";
import { useFormatLocale, useTranslations } from "@/lib/i18n/locale-context";
import { toBcp47 } from "@/lib/i18n/locales";
import {
  formatDatetimeLocalValue,
  parseDatetimeLocalValue,
  type StatisticsOverviewAtMs,
} from "@/lib/statistics-overview-time";

type Props = {
  atMs: StatisticsOverviewAtMs;
  onChange: (atMs: StatisticsOverviewAtMs) => void;
  /** Bei „Jetzt“: tatsächlicher Daten-Zeitpunkt der Kacheln. */
  displayedAtMs?: number;
  className?: string;
  /** Button look ("Zeitpunkt: Jetzt ▾") for the data overview header. */
  chip?: boolean;
};

export default function StatisticsTimePointPicker({
  atMs,
  onChange,
  displayedAtMs,
  className = "",
  chip = false,
}: Props) {
  const t = useTranslations();
  const formatLocale = useFormatLocale();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const [draft, setDraft] = useState(() =>
    atMs != null ? formatDatetimeLocalValue(atMs) : formatDatetimeLocalValue(Date.now()),
  );

  const displayValue = useMemo(() => {
    if (atMs == null) {
      if (displayedAtMs != null) {
        return t("statistics.timePointNowAt", {
          time: new Intl.DateTimeFormat(toBcp47(formatLocale), { hour: "2-digit", minute: "2-digit", hour12: false }).format(displayedAtMs),
        });
      }
      return t("statistics.timePointNow");
    }
    return formatLocalDateTimeShort(atMs, formatLocale);
  }, [atMs, displayedAtMs, formatLocale, t]);

  const nowButtonLabel = useMemo(() => {
    if (displayedAtMs == null) return t("statistics.timePointNow");
    return t("statistics.timePointNowAt", {
      time: new Intl.DateTimeFormat(toBcp47(formatLocale), { hour: "2-digit", minute: "2-digit", hour12: false }).format(displayedAtMs),
    });
  }, [displayedAtMs, formatLocale, t]);

  const openMenu = () => {
    setDraft(atMs != null ? formatDatetimeLocalValue(atMs) : formatDatetimeLocalValue(Date.now()));
    setOpen(true);
  };

  const closeMenu = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  return (
    <div className={`stats-filter-control stats-time-picker stats-time-point-control${className ? ` ${className}` : ""}`}>
      <button
        ref={triggerRef}
        type="button"
        className={chip ? "pm-zonechip" : `stats-filter-control-trigger${open ? " stats-filter-control-trigger--open" : ""}`}
        onClick={() => (open ? setOpen(false) : openMenu())}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls={open ? menuId : undefined}
      >
        {chip ? (
          <span>{t("statistics.timePoint")}: {displayValue} ▾</span>
        ) : (
          <>
            <span className="stats-filter-control-eyebrow">{t("statistics.timePoint")}</span>
            <span className="stats-filter-control-value">
              <span className="stats-filter-control-main">{displayValue}</span>
              <Icon name="chevron" size={11} className="stats-filter-control-chevron" />
            </span>
          </>
        )}
      </button>

      {open ? (
        <>
          <button
            type="button"
            className="stats-filter-control-backdrop"
            aria-label={t("common.close")}
            onClick={closeMenu}
          />
          <form
            id={menuId}
            className="stats-filter-control-menu stats-time-picker-menu"
            role="dialog"
            aria-label={t("statistics.timePoint")}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation();
                closeMenu();
              }
            }}
            onSubmit={(e) => {
              e.preventDefault();
              const parsed = parseDatetimeLocalValue(draft);
              if (parsed == null) return;
              onChange(parsed);
              closeMenu();
            }}
          >
            <button
              type="button"
              className={`stats-time-picker-now${atMs == null ? " stats-time-picker-now--active" : ""}`}
              onClick={() => {
                onChange(null);
                closeMenu();
              }}
            >
              {nowButtonLabel}
            </button>
            <label className="stats-time-picker-field">
              <span className="stats-time-picker-field-label">{t("statistics.timePointCustom")}</span>
              <input
                type="datetime-local"
                required
                autoFocus
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                className="stats-time-picker-input"
                aria-label={t("statistics.timePointCustom")}
              />
            </label>
            <button
              type="submit"
              className="stats-time-picker-apply"
            >
              {t("statistics.timePointApply")}
            </button>
          </form>
        </>
      ) : null}
    </div>
  );
}
