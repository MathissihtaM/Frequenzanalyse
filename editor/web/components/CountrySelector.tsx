"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";
import { formatZoneCode, sortedSyncZones, zoneLabel, type SyncZoneCode } from "@/lib/zone-labels";
import { useZone } from "@/lib/zone/zone-context";

type Props = {
  className?: string;
  id?: string;
  compact?: boolean;
  chip?: boolean;
  allowAutomatic?: boolean;
  value?: SyncZoneCode;
  allowedZones?: readonly SyncZoneCode[];
  onChange?: (zone: SyncZoneCode) => void;
};

export default function CountrySelector({
  className = "", id, compact = false, chip = false, allowAutomatic = false,
  value, allowedZones, onChange,
}: Props) {
  const { zone: current, setZone, resetZone, source, ready } = useZone();
  const { locale } = useLocale();
  const t = useTranslations();
  const menuId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const search = useRef({ text: "", at: 0 });
  const [open, setOpen] = useState(false);
  const zone = value ?? current;
  const controlled = value !== undefined || onChange !== undefined;
  const automatic = allowAutomatic && !controlled;
  const pending = !controlled && !ready;
  const autoSelected = automatic && (pending || source === "automatic" || source === "fallback");
  const autoLabel = pending || !autoSelected ? t("common.automaticCountrySelect")
    : t(source === "fallback" ? "common.automaticCountryFallback" : "common.automaticCountry", { country: zoneLabel(zone, locale) });
  const code = formatZoneCode(zone, locale);
  const display = chip ? t("common.zoneShort") + ": " + code : autoSelected ? autoLabel
    : pending ? t("common.loading") : compact ? code : code + " — " + zoneLabel(zone, locale);
  const zones = sortedSyncZones(locale).filter(z => !allowedZones || allowedZones.includes(z));
  const options = [
    ...(automatic ? [{ value: "auto", code: "", name: autoLabel }] : []),
    ...zones.map(z => ({ value: z, code: formatZoneCode(z, locale), name: zoneLabel(z, locale) })),
  ];
  const selected = autoSelected ? "auto" : pending ? undefined : zone;

  function positionMenu() {
    if (!trigger.current || !menu.current) return;
    const rect = trigger.current.getBoundingClientRect();
    const gap = 4, edge = 8;
    const width = Math.min(Math.max(rect.width, 304), document.documentElement.clientWidth - edge * 2);
    const below = window.innerHeight - rect.bottom - gap - edge;
    const above = rect.top - gap - edge;
    const up = below < 300 && above > below;
    Object.assign(menu.current.style, {
      width: width + "px", maxHeight: Math.max(0, Math.min(360, up ? above : below)) + "px",
      left: Math.max(edge, Math.min(rect.left, document.documentElement.clientWidth - width - edge)) + "px",
      top: up ? "auto" : rect.bottom + gap + "px",
      bottom: up ? window.innerHeight - rect.top + gap + "px" : "auto",
    });
  }

  useEffect(() => {
    if (!open) return;
    window.addEventListener("resize", positionMenu);
    window.addEventListener("scroll", positionMenu, true);
    return () => {
      window.removeEventListener("resize", positionMenu);
      window.removeEventListener("scroll", positionMenu, true);
    };
  }, [open]);

  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    const rows = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="option"]'));
    const index = rows.indexOf(document.activeElement as HTMLButtonElement);
    let next;
    switch (event.key) {
      case "Escape":
        event.preventDefault();
        event.stopPropagation();
        menu.current?.hidePopover();
        trigger.current?.focus();
        return;
      case "Enter":
      case " ":
        event.preventDefault();
        rows[index]?.click();
        return;
      case "ArrowDown": next = Math.min(rows.length - 1, index + 1); break;
      case "ArrowUp": next = Math.max(0, index - 1); break;
      case "Home": next = 0; break;
      case "End": next = rows.length - 1; break;
      default: {
        if (event.key.length !== 1 || event.key === " " || event.ctrlKey || event.metaKey || event.altKey) return;
        const now = Date.now();
        const text = (now - search.current.at < 650 ? search.current.text : "") + event.key.toLocaleLowerCase(locale);
        search.current = { text, at: now };
        next = options.findIndex(row => [row.code, row.name].some(s => s.toLocaleLowerCase(locale).startsWith(text)));
      }
    }
    event.preventDefault();
    rows[next]?.focus();
  }

  return (
    <div className={`inline-flex min-w-0 flex-col gap-0.5 ${className}`}>
      {!chip && <label htmlFor={id ?? menuId + "-trigger"} className="text-[10px] font-medium uppercase tracking-wide text-[var(--fg-subtle)]">{t("common.country")}</label>}
      <button type="button" ref={trigger} id={id ?? menuId + "-trigger"} popoverTarget={menuId}
        className={chip ? "pm-zonechip" : "pm-zone-field"} aria-label={t("common.selectCountry") + ", " + display}
        aria-haspopup="listbox" aria-expanded={open} aria-controls={menuId}
        onKeyDown={event => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            menu.current?.showPopover();
          }
        }}>
        <span className="truncate">{display}</span><span className="pm-zone-caret" aria-hidden="true" />
      </button>
      <div ref={menu} id={menuId} popover="auto" role="listbox" aria-label={t("common.selectCountry")}
        className="pm-zone-menu" onKeyDown={navigate}
        onBlur={event => {
          if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget) && event.relatedTarget !== trigger.current) menu.current?.hidePopover();
        }}
        onBeforeToggle={event => { if (event.newState === "open") positionMenu(); }}
        onToggle={event => {
          const shown = event.currentTarget.matches(":popover-open");
          setOpen(shown);
          if (shown) {
            search.current.text = "";
            const first = menu.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]') ?? menu.current?.querySelector("button");
            first?.focus({ preventScroll: true });
            if (first && menu.current) menu.current.scrollTop = Math.max(0, first.offsetTop - menu.current.clientHeight / 2);
          }
        }}>
        {options.map(row => (
          <button key={row.value} type="button" role="option" tabIndex={-1} aria-selected={row.value === selected}
            className="stats-zone-picker-item" onClick={() => {
              if (row.value === "auto") resetZone(); else (onChange ?? setZone)(row.value as SyncZoneCode);
              menu.current?.hidePopover();
              trigger.current?.focus();
            }}>
            {row.code && <span className="stats-zone-picker-item-code">{row.code}</span>}
            <span className={`stats-zone-picker-item-name${row.code ? "" : " pm-zone-automatic"}`}>{row.name}</span>
            {row.value === selected && <span className="pm-zone-check" aria-hidden="true">✓</span>}
          </button>
        ))}
      </div>
    </div>
  );
}
