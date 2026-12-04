import { MS_HOUR } from "@/lib/time-units";

/** Single scalar time series point (ENTSO-E scalar `data` in MW or other unit). */
export type SeriesPoint = { t: number; mw: number | null; slope15PerMinute?: number };

export type OperatorParamDef = {
  id: string;
  type: "number";
  default: number;
  step?: number;
  min?: number;
  max?: number;
};

export type SeriesOperatorDef = {
  id: string;
  params: readonly OperatorParamDef[];
  apply: (points: SeriesPoint[], params: Record<string, number>) => SeriesPoint[];
};

type Num = (r: Record<string, number>, id: string, d: number) => number;
const num: Num = (r, id, d) => (typeof r[id] === "number" && Number.isFinite(r[id]) ? r[id]! : d);

function sortedByT(points: SeriesPoint[]): SeriesPoint[] {
  return [...points].sort((a, b) => a.t - b.t);
}

function rollingWindow(
  points: SeriesPoint[],
  windowMs: number,
  reducer: (win: { t: number; mw: number }[]) => number | null,
): SeriesPoint[] {
  const p = sortedByT(points);
  if (p.length === 0) return [];
  let left = 0;
  const out: SeriesPoint[] = [];
  for (let i = 0; i < p.length; i++) {
    const t = p[i]!.t;
    const t0 = t - windowMs;
    while (left < i && p[left]!.t < t0) left++;
    const win: { t: number; mw: number }[] = [];
    for (let j = left; j <= i; j++) {
      const v = p[j]!.mw;
      if (v != null && Number.isFinite(v)) win.push({ t: p[j]!.t, mw: v });
    }
    const m = win.length ? reducer(win) : null;
    out.push({ t, mw: m != null && Number.isFinite(m) ? m : null });
  }
  return out;
}

const rollingMean: SeriesOperatorDef = {
  id: "rolling_mean",
  params: [{ id: "hours", type: "number", default: 24, min: 1, max: 24 * 90, step: 1 }],
  apply: (points, params) => {
    const h = Math.max(0.1, num(params, "hours", 24));
    return rollingWindow(points, h * MS_HOUR, (w) => w.reduce((s, p) => s + p.mw, 0) / w.length);
  },
};

const rollingMax: SeriesOperatorDef = {
  id: "rolling_max",
  params: [{ id: "hours", type: "number", default: 24, min: 1, max: 24 * 90, step: 1 }],
  apply: (points, params) => {
    const h = Math.max(0.1, num(params, "hours", 24));
    return rollingWindow(points, h * MS_HOUR, (w) => Math.max(...w.map((x) => x.mw)));
  },
};

const rollingMin: SeriesOperatorDef = {
  id: "rolling_min",
  params: [{ id: "hours", type: "number", default: 24, min: 1, max: 24 * 90, step: 1 }],
  apply: (points, params) => {
    const h = Math.max(0.1, num(params, "hours", 24));
    return rollingWindow(points, h * MS_HOUR, (w) => Math.min(...w.map((x) => x.mw)));
  },
};

const thresholdFilter: SeriesOperatorDef = {
  id: "threshold_filter",
  params: [
    { id: "min", type: "number", default: 0, step: 0.1 },
    { id: "max", type: "number", default: 1e9, step: 0.1 },
  ],
  apply: (points, params) => {
    const minV = num(params, "min", 0);
    const maxV = num(params, "max", 1e9);
    return points.map((p) => {
      if (p.mw == null || !Number.isFinite(p.mw)) return p;
      if (p.mw < minV || p.mw > maxV) return { t: p.t, mw: null };
      return p;
    });
  },
};

const thresholdClip: SeriesOperatorDef = {
  id: "threshold_clip",
  params: [
    { id: "min", type: "number", default: 0, step: 0.1 },
    { id: "max", type: "number", default: 1e9, step: 0.1 },
  ],
  apply: (points, params) => {
    const minV = num(params, "min", 0);
    const maxV = num(params, "max", 1e9);
    const lo = Math.min(minV, maxV);
    const hi = Math.max(minV, maxV);
    return points.map((p) => {
      if (p.mw == null || !Number.isFinite(p.mw)) return p;
      return { t: p.t, mw: Math.min(hi, Math.max(lo, p.mw)) };
    });
  },
};

function lineFromConstant(points: SeriesPoint[], value: number | null): SeriesPoint[] {
  if (value == null || !Number.isFinite(value)) {
    return points.map((p) => ({ t: p.t, mw: null }));
  }
  return points.map((p) => ({ t: p.t, mw: value }));
}

const meanLine: SeriesOperatorDef = {
  id: "mean_line",
  params: [],
  apply: (points) => {
    const vals = points.map((p) => p.mw).filter((v): v is number => v != null && Number.isFinite(v));
    const m = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
    return lineFromConstant(points, m);
  },
};

const medianLine: SeriesOperatorDef = {
  id: "median_line",
  params: [],
  apply: (points) => {
    const vals = points.map((p) => p.mw).filter((v): v is number => v != null && Number.isFinite(v));
    if (!vals.length) return lineFromConstant(points, null);
    const s = [...vals].sort((a, b) => a - b);
    const mid = Math.floor(s.length / 2);
    const med = s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
    return lineFromConstant(points, med);
  },
};

const quantileLine: SeriesOperatorDef = {
  id: "quantile_line",
  params: [{ id: "q", type: "number", default: 0.9, min: 0, max: 1, step: 0.01 }],
  apply: (points, params) => {
    let q = num(params, "q", 0.9);
    if (!Number.isFinite(q)) q = 0.5;
    q = Math.max(0, Math.min(1, q));
    const vals = points
      .map((p) => p.mw)
      .filter((v): v is number => v != null && Number.isFinite(v))
      .sort((a, b) => a - b);
    if (!vals.length) return lineFromConstant(points, null);
    if (q <= 0) return lineFromConstant(points, vals[0]!);
    if (q >= 1) return lineFromConstant(points, vals[vals.length - 1]!);
    const i = (vals.length - 1) * q;
    const lo = Math.floor(i);
    const hi = Math.ceil(i);
    if (lo === hi) return lineFromConstant(points, vals[lo]!);
    const t = i - lo;
    return lineFromConstant(points, vals[lo]! * (1 - t) + vals[hi]! * t);
  },
};

const cumsum: SeriesOperatorDef = {
  id: "cumsum",
  params: [],
  apply: (points) => {
    const p = sortedByT(points);
    let s = 0;
    return p.map((r) => {
      if (r.mw == null || !Number.isFinite(r.mw)) return { t: r.t, mw: null };
      s += r.mw;
      return { t: r.t, mw: s };
    });
  },
};

const diff: SeriesOperatorDef = {
  id: "diff",
  params: [],
  apply: (points) => {
    const p = sortedByT(points);
    const out: SeriesPoint[] = [];
    for (let i = 0; i < p.length; i++) {
      const cur = p[i]!;
      if (i === 0) {
        out.push({ t: cur.t, mw: null });
        continue;
      }
      const prev = p[i - 1]!;
      if (cur.mw == null || prev.mw == null) out.push({ t: cur.t, mw: null });
      else if (!Number.isFinite(cur.mw) || !Number.isFinite(prev.mw)) out.push({ t: cur.t, mw: null });
      else out.push({ t: cur.t, mw: cur.mw - prev.mw });
    }
    return out;
  },
};

const normalize: SeriesOperatorDef = {
  id: "normalize",
  params: [],
  apply: (points) => {
    const vals = points.map((p) => p.mw).filter((v): v is number => v != null && Number.isFinite(v));
    if (vals.length === 0) return points.map((p) => ({ ...p }));
    const lo = Math.min(...vals);
    const hi = Math.max(...vals);
    if (lo === hi) {
      return points.map((p) => ({ t: p.t, mw: p.mw == null || !Number.isFinite(p.mw) ? p.mw : 0.5 }));
    }
    return points.map((p) => {
      if (p.mw == null || !Number.isFinite(p.mw)) return p;
      return { t: p.t, mw: (p.mw - lo) / (hi - lo) };
    });
  },
};

const zscore: SeriesOperatorDef = {
  id: "zscore",
  params: [],
  apply: (points) => {
    const vals = points.map((p) => p.mw).filter((v): v is number => v != null && Number.isFinite(v));
    if (vals.length < 2) {
      return points.map((p) => ({ t: p.t, mw: p.mw == null || !Number.isFinite(p.mw) ? p.mw : 0 }));
    }
    const m = vals.reduce((a, b) => a + b, 0) / vals.length;
    const v = vals.map((x) => (x - m) ** 2);
    const s = Math.sqrt(v.reduce((a, b) => a + b, 0) / vals.length) || 1e-9;
    return points.map((p) => {
      if (p.mw == null || !Number.isFinite(p.mw)) return p;
      return { t: p.t, mw: (p.mw - m) / s };
    });
  },
};

export const BLOCK_SLOPE = "quarter_hour_slope";
const quarterHourSlope: SeriesOperatorDef = {
  id: BLOCK_SLOPE,
  params: [],
  apply: points => {
    const blocks = new Map<number, SeriesPoint[]>();
    const byTime = new Map(points.map(point => [point.t, point]));
    for (const point of points) {
      if (!Number.isFinite(point.t)) continue;
      const start = Math.floor(point.t / 900000) * 900000;
      const block = blocks.get(start);
      if (block) block.push(point);
      else blocks.set(start, [point]);
    }
    return [...blocks].sort(([a], [b]) => a - b).map(([t, block]) => {
      const cached = block.find(p => p.t === t && Number.isFinite(p.slope15PerMinute));
      if (cached) return { t, mw: cached.slope15PerMinute! };

      let n = 0, meanTime = 0, meanValue = 0, variance = 0, covariance = 0;
      for (const p of block) {
        if (p.mw === null || !Number.isFinite(p.mw)) continue;
        const minute = (p.t - t) / 60000;
        const dt = minute - meanTime;
        n++;
        meanTime += dt / n;
        meanValue += (p.mw - meanValue) / n;
        variance += dt * (minute - meanTime);
        covariance += dt * (p.mw - meanValue);
      }
      if (variance > 0) return { t, mw: covariance / variance };
      const start = byTime.get(t)?.mw;
      const end = byTime.get(t + 900000)?.mw;
      // Quarter-hour aggregates have one sample per block. Use the adjacent
      // boundary value to estimate the ramp, preserving gaps in the source.
      const ramp = start != null && end != null && Number.isFinite(start) && Number.isFinite(end)
        ? (end - start) / 15 : null;
      return { t, mw: ramp };
    });
  },
};

export const RECURRING_TIME_FILTER = "recurring_time_filter";
export const weekdays = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];
const minutePerDay = 1440;
const berlinTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Berlin",
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const mondayFirst = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function recurringTimeSettings(params: Record<string, number>) {
  const within = (id: string, fallback: number, max: number) =>
    Math.min(max, Math.max(0, Math.trunc(num(params, id, fallback))));
  return {
    weekly: params.weekly === 1,
    startDay: within("startDay", 0, 6),
    endDay: within("endDay", 4, 6),
    startTime: within("startTime", 8 * 60, 1439),
    endTime: within("endTime", 18 * 60, 1439),
  };
}

export function clockTime(minutes: number) {
  return [Math.floor(minutes / 60), minutes % 60].map(n => String(n).padStart(2, "0")).join(":");
}

const recurringTimeFilter: SeriesOperatorDef = {
  id: RECURRING_TIME_FILTER,
  params: Object.entries({ weekly: 0, startDay: 0, endDay: 4, startTime: 480, endTime: 1080 })
    .map(([id, value]) => ({ id, type: "number", default: value })),
  apply: (points, params) => {
    const { weekly, startDay, endDay, startTime, endTime } = recurringTimeSettings(params);
    const start = startTime + (weekly ? startDay * minutePerDay : 0);
    const end = endTime + (weekly ? endDay * minutePerDay : 0);
    if (start === end) return points;
    return points.map(point => {
      if (point.mw === null || !Number.isFinite(point.t)) return point;
      const parts = berlinTime.formatToParts(point.t);
      const part = (type: string) => parts.find(item => item.type === type)?.value ?? "";
      const day = weekly ? mondayFirst.indexOf(part("weekday")) : 0;
      const minute = day * minutePerDay + Number(part("hour")) * 60 + Number(part("minute"));
      const included = start < end ? minute >= start && minute < end : minute >= start || minute < end;
      return included ? point : { t: point.t, mw: null };
    });
  },
};

const ALL: readonly SeriesOperatorDef[] = [
  {
    id: "abs",
    params: [],
    apply: points => points.map(({ t, mw }) => ({
      t,
      mw: mw !== null && Number.isFinite(mw) ? Math.abs(mw) : null,
    })),
  },
  rollingMean,
  quarterHourSlope,
  rollingMax,
  rollingMin,
  thresholdFilter,
  recurringTimeFilter,
  thresholdClip,
  meanLine,
  medianLine,
  quantileLine,
  cumsum,
  diff,
  normalize,
  zscore,
] as const;

const BY_ID: Record<string, SeriesOperatorDef> = Object.fromEntries(ALL.map((d) => [d.id, d])) as Record<
  string,
  SeriesOperatorDef
>;

export const OPERATOR_LIST = ALL;

export function getOperatorById(id: string): SeriesOperatorDef | undefined {
  return BY_ID[id];
}

export function defaultParamValues(def: SeriesOperatorDef): Record<string, number> {
  const o: Record<string, number> = {};
  for (const p of def.params) o[p.id] = p.default;
  return o;
}

export function runOperatorPipeline(
  points: SeriesPoint[],
  steps: { operatorId: string; params: Record<string, number> }[],
): SeriesPoint[] {
  let cur = points;
  for (const [index,s] of steps.entries()) {
    if (s.operatorId === BLOCK_SLOPE && index !== 0) return points.map(p => ({ t: p.t, mw: null }));
    const op = getOperatorById(s.operatorId);
    if (!op) continue;
    cur = op.apply(cur, s.params);
  }
  return cur;
}
