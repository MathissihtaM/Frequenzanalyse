"use client";

import { useEffect, useState } from "react";

import {
  colorStopToEditorValue,
  colorStopUnitLabel,
  colorsFromPaletteForCount,
  editorValueToColorStop,
  gradientPreviewCss,
  syncChannelMinMaxFromStops,
} from "@/lib/thematic-maps/color-stops-utils";
import { paletteOptions, resolveColorStops } from "@/lib/thematic-maps/legend-utils";
import type { MastrEnergyType, VizChannel, VizColorStop, VizScale } from "@/lib/thematic-maps/types";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";

type Props = {
  channel: VizChannel;
  energyType: MastrEnergyType;
  onChange: (channel: VizChannel) => void;
  unitLabelOverride?: string;
};

function formatEditorNumber(field: string, value: number): string {
  const v = colorStopToEditorValue(field, value);
  return Number.isInteger(v) ? String(v) : String(v);
}

function parseEditorNumber(field: string, raw: string): number | null {
  const trimmed = raw.trim().replace(",", ".");
  if (!trimmed || trimmed === "-" || trimmed === ".") return null;
  const n = Number(trimmed);
  if (!Number.isFinite(n)) return null;
  return editorValueToColorStop(field, n);
}

export function ColorStopsEditor({
  channel,
  energyType,
  onChange,
  unitLabelOverride,
}: Props) {
  const t = useTranslations();
  const { locale } = useLocale();
  const stops = channel.colorStops?.length
    ? channel.colorStops
    : resolveColorStops(channel, energyType);
  const unit = unitLabelOverride ?? colorStopUnitLabel(channel.field, locale);
  const preview = gradientPreviewCss([...stops].sort((a, b) => a.value - b.value));

  const [drafts, setDrafts] = useState<Record<number, string>>({});

  useEffect(() => {
    setDrafts({});
  }, [channel.field, energyType]);

  const patchStops = (nextStops: VizColorStop[]) => {
    onChange(
      syncChannelMinMaxFromStops({
        ...channel,
        colorStops: nextStops,
      }),
    );
  };

  const updateStop = (index: number, patch: Partial<VizColorStop>) => {
    const next = stops.map((s, i) => (i === index ? { ...s, ...patch } : s));
    patchStops(next);
  };

  const commitDraft = (index: number) => {
    const raw = drafts[index];
    if (raw === undefined) return;
    const parsed = parseEditorNumber(channel.field, raw);
    setDrafts((prev) => {
      const next = { ...prev };
      delete next[index];
      return next;
    });
    if (parsed != null) {
      updateStop(index, { value: parsed });
    }
  };

  const removeStop = (index: number) => {
    if (stops.length <= 2) return;
    setDrafts({});
    patchStops(stops.filter((_, i) => i !== index));
  };

  const addStop = () => {
    const sorted = [...stops].sort((a, b) => a.value - b.value);
    const last = sorted[sorted.length - 1]!;
    const prev = sorted[sorted.length - 2] ?? last;
    const step = Math.max(1, last.value - prev.value);
    const paletteId = channel.palette ?? "viridis";
    const newColor = colorsFromPaletteForCount(paletteId, stops.length + 1)[stops.length] ?? last.color;
    patchStops([...stops, { value: last.value + step, color: newColor }]);
  };

  const setPalettePreset = (paletteId: string) => {
    const colors = colorsFromPaletteForCount(paletteId, stops.length);
    onChange(
      syncChannelMinMaxFromStops({
        ...channel,
        palette: paletteId,
        colorStops: stops.map((s, i) => ({ ...s, color: colors[i] ?? s.color })),
      }),
    );
  };

  const setScale = (scale: VizScale) => {
    onChange({ ...channel, scale });
  };

  return (
    <div className="space-y-3 rounded-md border border-neutral-200 p-2 dark:border-neutral-800">
      <label className="block text-xs">
        {t("thematicMaps.colorPalette")}
        <select
          className="mt-1 w-full rounded border border-neutral-300 px-2 py-1 dark:border-neutral-700 dark:bg-neutral-900"
          value={channel.palette ?? "viridis"}
          onChange={(e) => setPalettePreset(e.target.value)}
        >
          {paletteOptions(locale).map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
      </label>

      <label className="block text-xs">
        {t("thematicMaps.scale")}
        <select
          className="mt-1 w-full rounded border border-neutral-300 px-2 py-1 dark:border-neutral-700 dark:bg-neutral-900"
          value={channel.scale}
          onChange={(e) => setScale(e.target.value as VizScale)}
        >
          <option value="linear">{t("thematicMaps.scaleLinear")}</option>
          <option value="log">{t("thematicMaps.scaleLog")}</option>
        </select>
      </label>

      <div>
        <p className="mb-2 text-[10px] text-neutral-500">{t("thematicMaps.colorStops")}</p>
        <div
          className="mb-3 w-full rounded border border-neutral-300 dark:border-neutral-600"
          style={{ background: preview, height: Math.max(48, stops.length * 20) }}
          aria-hidden
        />
        <ul className="space-y-2">
          {stops.map((stop, index) => (
            <li
              key={index}
              className="flex items-center gap-2 rounded border border-neutral-100 bg-neutral-50/80 p-1.5 dark:border-neutral-800 dark:bg-neutral-900/50"
            >
              <input
                type="color"
                value={stop.color}
                onChange={(e) => updateStop(index, { color: e.target.value })}
                className="h-9 w-10 shrink-0 cursor-pointer rounded border border-neutral-300 bg-transparent p-0.5 dark:border-neutral-600"
                aria-label={t("thematicMaps.colorStopAria", { index: index + 1 })}
              />
              <div className="flex min-w-0 flex-1 items-center gap-1">
                <input
                  type="text"
                  inputMode="decimal"
                  className="min-w-0 flex-1 rounded border border-neutral-300 px-2 py-1 text-xs tabular-nums dark:border-neutral-700 dark:bg-neutral-900"
                  value={drafts[index] ?? formatEditorNumber(channel.field, stop.value)}
                  onChange={(e) =>
                    setDrafts((prev) => ({ ...prev, [index]: e.target.value }))
                  }
                  onBlur={() => commitDraft(index)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.currentTarget.blur();
                    }
                  }}
                />
                {unit ? (
                  <span className="shrink-0 text-[10px] text-neutral-500">{unit}</span>
                ) : null}
              </div>
              <button
                type="button"
                className="shrink-0 px-1 text-xs text-red-600 disabled:opacity-30"
                onClick={() => removeStop(index)}
                disabled={stops.length <= 2}
                aria-label={t("thematicMaps.removeStop")}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="mt-2 text-xs text-neutral-700 hover:text-neutral-900 hover:underline dark:text-neutral-400 dark:hover:text-neutral-200"
          onClick={addStop}
        >
          {t("thematicMaps.addColorStop")}
        </button>
      </div>
    </div>
  );
}
