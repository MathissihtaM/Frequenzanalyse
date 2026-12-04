import fs from "node:fs";
import path from "node:path";

import { normalizeUtcHour } from "@/lib/scorecard/delivery-hours";

export const TSO_SLUGS: Record<string, string> = {
  "50Hertz": "50hertz",
  Amprion: "amprion",
  TenneT: "tennet",
  TransnetBW: "transnetbw",
};

export const TECH_COL: Record<string, string> = {
  solar: "solar_MW",
  wind_onshore: "wind_onshore_MW",
  wind_offshore: "wind_offshore_MW",
};

export const ROUTING_CELL_KEYS = [
  "solar/50Hertz",
  "wind_onshore/50Hertz",
  "wind_offshore/50Hertz",
  "solar/Amprion",
  "wind_onshore/Amprion",
  "solar/TenneT",
  "wind_onshore/TenneT",
  "wind_offshore/TenneT",
  "solar/TransnetBW",
  "wind_onshore/TransnetBW",
] as const;

function entsoeDataRoot(repoRoot: string): string {
  return path.join(repoRoot, "WeatherForecast/entsoe/data");
}

function zonalCsvPath(
  repoRoot: string,
  tso: string,
  kind: "A69" | "A75",
  year: string,
): string {
  const slug = TSO_SLUGS[tso];
  if (!slug) return "";
  const fname = kind === "A69" ? `dayahead_forecast_${year}.csv` : `actual_generation_${year}.csv`;
  return path.join(entsoeDataRoot(repoRoot), "tso", slug, kind, fname);
}

/** Parse zonal CSV rows for the given UTC hour keys. */
export function readZonalSeriesForHours(
  repoRoot: string,
  tso: string,
  tech: string,
  kind: "A69" | "A75",
  year: string,
  hoursUtc: string[],
): (number | null)[] {
  const col = TECH_COL[tech];
  if (!col) return hoursUtc.map(() => null);

  const filePath = zonalCsvPath(repoRoot, tso, kind, year);
  if (!filePath || !fs.existsSync(filePath)) return hoursUtc.map(() => null);

  const wanted = new Set(hoursUtc.map(normalizeUtcHour));
  const byHour = new Map<string, number>();

  const text = fs.readFileSync(filePath, "utf8");
  for (const line of text.split("\n")) {
    if (!line || line.startsWith("timestamp")) continue;
    const comma = line.indexOf(",");
    if (comma < 0) continue;
    const ts = normalizeUtcHour(line.slice(0, comma));
    if (!wanted.has(ts)) continue;
    const cols = line.split(",");
    const colIdx = kind === "A69" ? ["timestamp", "solar_MW", "wind_onshore_MW", "wind_offshore_MW"].indexOf(col) : ["timestamp", "solar_MW", "wind_onshore_MW", "wind_offshore_MW"].indexOf(col);
    const raw = cols[colIdx];
    if (raw === undefined || raw === "") continue;
    const n = Number(raw);
    if (Number.isFinite(n)) byHour.set(ts, n);
  }

  return hoursUtc.map((h) => byHour.get(normalizeUtcHour(h)) ?? null);
}

export function parseCellKey(cellKey: string): { tech: string; tso: string } | null {
  const slash = cellKey.indexOf("/");
  if (slash <= 0) return null;
  return { tech: cellKey.slice(0, slash), tso: cellKey.slice(slash + 1) };
}

export function sumSeries(values: (number | null)[][]): (number | null)[] {
  if (values.length === 0) return [];
  const len = values[0]?.length ?? 0;
  const out: (number | null)[] = [];
  for (let i = 0; i < len; i += 1) {
    let sum = 0;
    let any = false;
    for (const row of values) {
      const v = row[i];
      if (v !== null && v !== undefined && Number.isFinite(v)) {
        sum += v;
        any = true;
      }
    }
    out.push(any ? sum : null);
  }
  return out;
}
