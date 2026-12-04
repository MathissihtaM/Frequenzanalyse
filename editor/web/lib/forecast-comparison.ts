import { fetchEntsoeBlobs } from "@/lib/fetch-entsoe-blobs";
import type {
  ForecastNationalHourRow,
  ForecastRunDoc,
  ForecastTsoHourRow,
} from "@/lib/forecast-firestore";

export const FORECAST_COMPARISON_TSOS = [
  { label: "50Hertz", slug: "50hertz" },
  { label: "Amprion", slug: "amprion" },
  { label: "TenneT", slug: "tennet" },
  { label: "TransnetBW", slug: "transnetbw" },
] as const;

export const FORECAST_COMPARISON_TECHS = [
  { key: "solar", label: "Solar", modelField: "solar_p50" },
  { key: "wind_onshore", label: "Wind Onshore", modelField: "wind_on_p50" },
  { key: "wind_offshore", label: "Wind Offshore", modelField: "wind_off_p50" },
] as const;

type TechKey = (typeof FORECAST_COMPARISON_TECHS)[number]["key"];
type ModelField = (typeof FORECAST_COMPARISON_TECHS)[number]["modelField"];

export type ComparisonHour = {
  hourUtc: string;
  model: number | null;
  tsoDayAhead: number | null;
  actual: number | null;
};

export type ComparisonMetric = {
  samples: number;
  modelMae: number | null;
  tsoMae: number | null;
  skill: number | null;
  /** Absolute Energie-Abweichung über die bewerteten Stunden in GWh (Σ|Ist−Modell| / 1000). */
  modelAbsGwh: number | null;
  /** Absolute Energie-Abweichung der ÜNB über dieselben Stunden in GWh. */
  tsoAbsGwh: number | null;
  /** modelAbsGwh − tsoAbsGwh; negativ = Modell weicht weniger ab (besser). */
  excessGwh: number | null;
  /** 1 − modelAbsGwh / tsoAbsGwh — Skill auf Energiebasis (positiv = Modell besser). Robuster als der stündliche Ratio-Skill. */
  gwhSkill: number | null;
};

export type TsoTechComparison = {
  technology: TechKey;
  hours: ComparisonHour[];
  metrics: ComparisonMetric;
};

export type TsoForecastComparison = {
  tso: string;
  technologies: Record<TechKey, TsoTechComparison>;
};

export type ForecastComparison = {
  byTso: Record<string, TsoForecastComparison>;
  unavailablePaths: string[];
};

type ScalarData = Record<string, number>;

function asFiniteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function modelValue(row: ForecastTsoHourRow | undefined, field: ModelField): number | null {
  return asFiniteNumber(row?.[field]);
}

function normalizeIso(value: string): string | null {
  const epoch = Date.parse(value);
  return Number.isFinite(epoch) ? new Date(epoch).toISOString() : null;
}

function scalarData(value: unknown): ScalarData {
  if (!value || typeof value !== "object") return {};
  const raw = (value as { data?: unknown }).data;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};

  const result: ScalarData = {};
  for (const [timestamp, number] of Object.entries(raw as Record<string, unknown>)) {
    const normalized = normalizeIso(timestamp);
    const finite = asFiniteNumber(typeof number === "number" ? number : Number(number));
    if (normalized && finite != null) result[normalized] = finite;
  }
  return result;
}

/**
 * ENTSO-E-Blobs sind viertelstündlich. Der Modellvergleich läuft auf Stundenbasis:
 * ohne diese Aggregation matcht der exakte ISO-Join nur den :00-Punkt (erste 15 min
 * der Stunde) und verzerrt Rampen systematisch — bei Solar kippte so der 01.08.2026
 * von −1,5 GWh (Modell besser) auf +1,9 GWh (scheinbar schlechter) pro Zelle.
 */
function hourlyMeanScalarData(data: ScalarData): ScalarData {
  const sums = new Map<string, { sum: number; n: number }>();
  for (const [iso, value] of Object.entries(data)) {
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) continue;
    const hourIso = new Date(Math.floor(ms / 3_600_000) * 3_600_000).toISOString();
    const slot = sums.get(hourIso) ?? { sum: 0, n: 0 };
    slot.sum += value;
    slot.n += 1;
    sums.set(hourIso, slot);
  }
  const result: ScalarData = {};
  for (const [iso, { sum, n }] of sums) result[iso] = sum / n;
  return result;
}

export function buildComparisonHours(
  rows: ForecastTsoHourRow[],
  nationalHours: ForecastNationalHourRow[],
  targetDate: string,
  modelField: ModelField,
  tsoDayAhead: ScalarData,
  actual: ScalarData,
): ComparisonHour[] {
  const comparisonRows: ComparisonHour[] = [];
  for (const [index, row] of rows.entries()) {
    // `per_tso.hour_utc` is an HH:MM display label in production, not an ISO
    // join key. The national forecast rows share the same order and carry the
    // canonical ISO timestamps used by ENTSO-E blob data.
    const canonicalTimestamp = nationalHours[index]?.timestamp;
    const hourUtc =
      (canonicalTimestamp ? normalizeIso(canonicalTimestamp) : null) ??
      (row.hour_utc && /^\d{2}:\d{2}$/.test(row.hour_utc)
        ? normalizeIso(`${targetDate}T${row.hour_utc}:00.000Z`)
        : null);
    if (!hourUtc) continue;
    comparisonRows.push({
      hourUtc,
      model: modelValue(row, modelField),
      tsoDayAhead: tsoDayAhead[hourUtc] ?? null,
      actual: actual[hourUtc] ?? null,
    });
  }
  return comparisonRows.sort((a, b) => a.hourUtc.localeCompare(b.hourUtc));
}

export function computeComparisonMetric(hours: ComparisonHour[]): ComparisonMetric {
  const eligible = hours.filter(
    (hour) => hour.model != null && hour.tsoDayAhead != null && hour.actual != null,
  );
  if (eligible.length === 0) {
    return {
      samples: 0,
      modelMae: null,
      tsoMae: null,
      skill: null,
      modelAbsGwh: null,
      tsoAbsGwh: null,
      excessGwh: null,
      gwhSkill: null,
    };
  }

  const modelAbsSum = eligible.reduce((sum, hour) => sum + Math.abs(hour.actual! - hour.model!), 0);
  const tsoAbsSum = eligible.reduce((sum, hour) => sum + Math.abs(hour.actual! - hour.tsoDayAhead!), 0);
  const modelMae = modelAbsSum / eligible.length;
  const tsoMae = tsoAbsSum / eligible.length;
  // Stündliche MW-Werte über ganze Stunden summiert ergeben MWh; /1000 → GWh.
  const modelAbsGwh = modelAbsSum / 1000;
  const tsoAbsGwh = tsoAbsSum / 1000;

  return {
    samples: eligible.length,
    modelMae,
    tsoMae,
    skill: tsoMae > 0 ? 1 - modelMae / tsoMae : null,
    modelAbsGwh,
    tsoAbsGwh,
    excessGwh: modelAbsGwh - tsoAbsGwh,
    gwhSkill: tsoAbsGwh > 0 ? 1 - modelAbsGwh / tsoAbsGwh : null,
  };
}

function pathsForComparison(): string[] {
  return FORECAST_COMPARISON_TSOS.flatMap(({ slug }) =>
    FORECAST_COMPARISON_TECHS.flatMap(({ key }) => [
      `generation/forecast/da_tso/${slug}/${key}.json`,
      `generation/actual/tso/${slug}/${key}.json`,
    ]),
  );
}

/**
 * Joins one stored model run with its official ÜNB day-ahead and actual ENTSO-E
 * series. Missing or delayed source points remain `null`; metrics use only
 * complete three-way observations.
 */
export async function loadForecastComparison(run: ForecastRunDoc): Promise<ForecastComparison> {
  const rowsByTso = run.per_tso ?? {};
  const nationalHours = Array.isArray(run.hours) ? run.hours : [];
  // Delivery days run on local (CET/CEST) time, so their UTC hours start the
  // evening before `target_date`. Fetch a 48h window [date-1, date+1] so every
  // model hour finds its ENTSO-E counterpart regardless of DST; the join is by
  // exact ISO timestamp, so the extra leading points are simply unused.
  const targetStart = new Date(`${run.target_date}T00:00:00.000Z`);
  targetStart.setUTCDate(targetStart.getUTCDate() - 1);
  const targetEnd = new Date(`${run.target_date}T00:00:00.000Z`);
  targetEnd.setUTCDate(targetEnd.getUTCDate() + 1);

  const responses = await fetchEntsoeBlobs(pathsForComparison(), {
    from: targetStart.toISOString(),
    to: targetEnd.toISOString(),
  });
  const byPath = new Map(
    responses.map((response) => [response.path, hourlyMeanScalarData(scalarData(response.json))]),
  );
  const unavailablePaths = responses.filter((response) => !response.ok).map((response) => response.path);

  const byTso: Record<string, TsoForecastComparison> = {};
  for (const { label, slug } of FORECAST_COMPARISON_TSOS) {
    const rows = Array.isArray(rowsByTso[label]) ? rowsByTso[label]! : [];
    const technologies = {} as Record<TechKey, TsoTechComparison>;

    for (const { key, modelField } of FORECAST_COMPARISON_TECHS) {
      const hours = buildComparisonHours(
        rows,
        nationalHours,
        run.target_date,
        modelField,
        byPath.get(`generation/forecast/da_tso/${slug}/${key}.json`) ?? {},
        byPath.get(`generation/actual/tso/${slug}/${key}.json`) ?? {},
      );
      technologies[key] = { technology: key, hours, metrics: computeComparisonMetric(hours) };
    }
    byTso[label] = { tso: label, technologies };
  }

  return { byTso, unavailablePaths };
}
