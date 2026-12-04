import { useCallback, useMemo, useState } from "react";

import { formatLocalDateTimeMediumShort } from "@/lib/i18n/format";

import { MS_DAY, MS_HOUR } from "@/lib/time-units";

export { MS_DAY, MS_HOUR, ENTSOE_MAX_LOOKAHEAD_MS } from "@/lib/time-units";

export type RangePresetId = "24h" | "7d" | "30d" | "90d" | "all" | "custom";

/** Gespeicherter Dashboard-Zeitraum; bei `custom` nur Fensterbreite (rollierend bis „jetzt“). */
export type DashboardTimeRangePersisted =
  | { presetId: Exclude<RangePresetId, "custom"> }
  | { presetId: "custom"; customWindowMs: number };

export const RANGE_PRESETS: { id: Exclude<RangePresetId, "custom">; label: string }[] = [
  { id: "24h", label: "Letzte 24 Std." },
  { id: "7d", label: "Letzte 7 Tage" },
  { id: "30d", label: "Letzte 30 Tage" },
  { id: "90d", label: "Letzte 90 Tage" },
  { id: "all", label: "Alle Daten" },
];

export function toDatetimeLocalValue(ms: number): string {
  const d = new Date(ms);
  const z = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}`;
}

export function parseDatetimeLocal(s: string): number | null {
  const t = Date.parse(s);
  return Number.isFinite(t) ? t : null;
}

export function presetRollingWindowMs(id: Exclude<RangePresetId, "custom" | "all">): number {
  switch (id) {
    case "24h":
      return 24 * MS_HOUR;
    case "7d":
      return 7 * MS_DAY;
    case "30d":
      return 30 * MS_DAY;
    case "90d":
      return 90 * MS_DAY;
    default:
      return 30 * MS_DAY;
  }
}

export type RollingPresetId = Exclude<RangePresetId, "custom" | "all">;

/**
 * Fixed-width rolling window; forecast series shift part of the span into the future.
 * E.g. 7d + 48h lookahead → [now−5d, now+48h] (exactly 7 days).
 */
export function rollingPresetBounds(
  presetId: RollingPresetId,
  lookaheadMs: number,
  now = Date.now(),
): { startMs: number; endMs: number } {
  const windowMs = presetRollingWindowMs(presetId);
  const futureMs = Math.min(Math.max(0, lookaheadMs), windowMs);
  const endMs = now + futureMs;
  const startMs = endMs - windowMs;
  return { startMs, endMs };
}

/**
 * Fetch window for rolling presets with forecast lookahead: load the full preset
 * width into the past (not only the theoretical display start) so a shifted
 * display window after `adjustBoundsToDataExtent` still has data.
 */
export function rollingPresetFetchBounds(
  presetId: RollingPresetId,
  lookaheadMs: number,
  now = Date.now(),
): { startMs: number; endMs: number } {
  const display = rollingPresetBounds(presetId, lookaheadMs, now);
  if (lookaheadMs <= 0) {
    return display;
  }
  const windowMs = presetRollingWindowMs(presetId);
  return { startMs: now - windowMs, endMs: display.endMs };
}

/**
 * Time window for `GET /blob?from&to` (entsoe_api) matching the range toolbar.
 * Omitting both = full document (preset `"all"`).
 */
export function isoRangeForEntsoeBlob(params: {
  presetId: RangePresetId;
  customStartStr: string;
  customEndStr: string;
  /** Max forecast horizon of loaded series (ms); 0 for actual-only. */
  lookaheadMs?: number;
}): { from: string | undefined; to: string | undefined } {
  const { presetId, customStartStr, customEndStr, lookaheadMs = 0 } = params;
  const now = Date.now();
  if (presetId === "all") {
    return { from: undefined, to: undefined };
  }
  if (presetId === "custom") {
    const a = customStartStr ? parseDatetimeLocal(customStartStr) : null;
    const b = customEndStr ? parseDatetimeLocal(customEndStr) : null;
    if (a != null && b != null) {
      const start = Math.min(a, b);
      const end = Math.max(a, b);
      return { from: new Date(start).toISOString(), to: new Date(end).toISOString() };
    }
    return {
      from: new Date(now - 30 * MS_DAY).toISOString(),
      to: new Date(now).toISOString(),
    };
  }
  const { startMs, endMs } = rollingPresetFetchBounds(presetId, lookaheadMs, now);
  return { from: new Date(startMs).toISOString(), to: new Date(endMs).toISOString() };
}

/**
 * When a rolling preset shifts into the future but data is missing or shorter than
 * planned lookahead, anchor the window at the last actual point and shift the full
 * preset width into the past.
 */
export function adjustBoundsToDataExtent<T extends { t: number }>(params: {
  presetId: RangePresetId;
  theoreticalStartMs: number;
  theoreticalEndMs: number;
  windowMs: number;
  lookaheadMs: number;
  points: T[];
  now?: number;
}): { startMs: number; endMs: number; filteredPoints: T[] } {
  const {
    presetId,
    theoreticalStartMs,
    theoreticalEndMs,
    windowMs,
    lookaheadMs,
    points,
    now = Date.now(),
  } = params;

  const validInTheory = points.filter(
    (p) => Number.isFinite(p.t) && p.t >= theoreticalStartMs && p.t <= theoreticalEndMs,
  );

  const isRollingWithLookahead =
    lookaheadMs > 0 && presetId !== "all" && presetId !== "custom" && windowMs > 0;

  if (!isRollingWithLookahead) {
    return {
      startMs: theoreticalStartMs,
      endMs: theoreticalEndMs,
      filteredPoints: validInTheory,
    };
  }

  const upToTheoryEnd = points.filter(
    (p) => Number.isFinite(p.t) && p.t <= theoreticalEndMs,
  );

  if (upToTheoryEnd.length === 0) {
    return {
      startMs: theoreticalStartMs,
      endMs: theoreticalEndMs,
      filteredPoints: validInTheory,
    };
  }

  const lastT = upToTheoryEnd[upToTheoryEnd.length - 1]!.t;
  const futureMs = Math.max(0, lastT - now);
  const plannedFutureMs = Math.min(Math.max(0, lookaheadMs), windowMs);

  if (futureMs < plannedFutureMs) {
    const effectiveEndMs = lastT;
    const effectiveStartMs = effectiveEndMs - windowMs;
    return {
      startMs: effectiveStartMs,
      endMs: effectiveEndMs,
      filteredPoints: points.filter((p) => p.t >= effectiveStartMs && p.t <= effectiveEndMs),
    };
  }

  return {
    startMs: theoreticalStartMs,
    endMs: theoreticalEndMs,
    filteredPoints: validInTheory,
  };
}

/** Filter by time window; requires `points` sorted by ascending `t` for correct "all" span. */
export function computeTimeRangeView<T extends { t: number }>(
  points: T[],
  presetId: RangePresetId,
  customStartStr: string,
  customEndStr: string,
  lookaheadMs = 0,
): { startMs: number; endMs: number; filteredPoints: T[]; rangeLabel: string } {
  const now = Date.now();
  let start: number;
  let end: number;
  let windowMs = 0;

  if (presetId === "all") {
    if (points.length === 0) {
      start = now - 30 * MS_DAY;
      end = now;
    } else {
      start = points[0].t;
      end = points[points.length - 1].t;
    }
  } else if (presetId === "custom") {
    const a = customStartStr ? parseDatetimeLocal(customStartStr) : null;
    const b = customEndStr ? parseDatetimeLocal(customEndStr) : null;
    if (a != null && b != null) {
      start = Math.min(a, b);
      end = Math.max(a, b);
    } else {
      end = now;
      start = end - 30 * MS_DAY;
    }
  } else {
    windowMs = presetRollingWindowMs(presetId);
    ({ startMs: start, endMs: end } = rollingPresetBounds(presetId, lookaheadMs, now));
  }

  const { startMs, endMs, filteredPoints } = adjustBoundsToDataExtent({
    presetId,
    theoreticalStartMs: start,
    theoreticalEndMs: end,
    windowMs,
    lookaheadMs,
    points,
    now,
  });

  const fmt = (ms: number) => formatLocalDateTimeMediumShort(ms);

  return {
    startMs,
    endMs,
    filteredPoints,
    rangeLabel: `${fmt(startMs)} – ${fmt(endMs)}`,
  };
}

const MAX_CUSTOM_WINDOW_MS = 366 * MS_DAY;

export const DEFAULT_DASHBOARD_TIME_RANGE: DashboardTimeRangePersisted = {
  presetId: "7d",
};

/** Für Firestore: Schnellwahl als `presetId`; „Benutzerdefiniert“ als Fensterbreite (nicht fixe Daten). */
export function serializeDashboardTimeRange(
  presetId: RangePresetId,
  customStartStr: string,
  customEndStr: string,
): DashboardTimeRangePersisted {
  if (presetId !== "custom") {
    return { presetId };
  }
  const a = customStartStr ? parseDatetimeLocal(customStartStr) : null;
  const b = customEndStr ? parseDatetimeLocal(customEndStr) : null;
  let windowMs = 7 * MS_DAY;
  if (a != null && b != null) {
    windowMs = Math.max(MS_HOUR, Math.min(MAX_CUSTOM_WINDOW_MS, Math.abs(b - a)));
  }
  return { presetId: "custom", customWindowMs: windowMs };
}

/** Aus gespeichertem Dashboard-Zustand; `custom` wird auf Endzeit „jetzt“ ausgerichtet. */
export function applyDashboardTimeRangePersisted(
  persisted: DashboardTimeRangePersisted | undefined,
): { presetId: RangePresetId; customStartStr: string; customEndStr: string } {
  if (!persisted) {
    return { presetId: "7d", customStartStr: "", customEndStr: "" };
  }
  if (persisted.presetId !== "custom") {
    return { presetId: persisted.presetId, customStartStr: "", customEndStr: "" };
  }
  let ms = persisted.customWindowMs;
  if (typeof ms !== "number" || !Number.isFinite(ms) || ms < MS_HOUR) {
    ms = 7 * MS_DAY;
  }
  ms = Math.min(ms, MAX_CUSTOM_WINDOW_MS);
  const end = Date.now();
  const start = end - ms;
  return {
    presetId: "custom",
    customStartStr: toDatetimeLocalValue(start),
    customEndStr: toDatetimeLocalValue(end),
  };
}

export function useTimeRangeFilter<T extends { t: number }>(
  points: T[],
  defaultPreset: RangePresetId = "7d",
  lookaheadMs = 0,
) {
  const [presetId, setPresetId] = useState<RangePresetId>(defaultPreset);
  const [customStartStr, setCustomStartStr] = useState("");
  const [customEndStr, setCustomEndStr] = useState("");

  const applyPreset = useCallback(
    (id: RangePresetId) => {
      if (id === "custom" && presetId !== "custom") {
        const end = Date.now();
        const start = end - 30 * MS_DAY;
        setCustomStartStr(toDatetimeLocalValue(start));
        setCustomEndStr(toDatetimeLocalValue(end));
      }
      setPresetId(id);
    },
    [presetId],
  );

  const { startMs, endMs, filteredPoints, rangeLabel } = useMemo(
    () => computeTimeRangeView(points, presetId, customStartStr, customEndStr, lookaheadMs),
    [points, presetId, customStartStr, customEndStr, lookaheadMs],
  );

  const replaceFromPersisted = useCallback((persisted?: DashboardTimeRangePersisted) => {
    const next = applyDashboardTimeRangePersisted(persisted);
    setPresetId(next.presetId);
    setCustomStartStr(next.customStartStr);
    setCustomEndStr(next.customEndStr);
  }, []);

  return {
    presetId,
    setPresetId,
    applyPreset,
    customStartStr,
    setCustomStartStr,
    customEndStr,
    setCustomEndStr,
    startMs,
    endMs,
    filteredPoints,
    rangeLabel,
    replaceFromPersisted,
  };
}
