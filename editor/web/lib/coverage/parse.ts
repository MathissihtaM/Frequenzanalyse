import type { CoverageCellEntry, CoverageDailyRecord } from "@/lib/coverage/types";

function asNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function asInt(value: unknown): number {
  const n = asNumber(value);
  return n === null ? 0 : Math.trunc(n);
}

function parseCellEntry(raw: unknown): CoverageCellEntry | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const nScorable = asInt(o.n_scorable);
  if (nScorable <= 0) return null;
  return {
    nInside: asInt(o.n_inside),
    nScorable,
    coveragePct: asNumber(o.coverage_pct),
  };
}

export function parseCoverageDailyRecord(raw: unknown): CoverageDailyRecord | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const deliveryDate = typeof o.delivery_date === "string" ? o.delivery_date : "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(deliveryDate)) return null;

  const nScorable = asInt(o.n_scorable);
  if (nScorable <= 0) return null;

  let cells: Record<string, CoverageCellEntry> | null = null;
  const rawCells = o.cells;
  if (rawCells && typeof rawCells === "object" && !Array.isArray(rawCells)) {
    const parsed: Record<string, CoverageCellEntry> = {};
    for (const [key, value] of Object.entries(rawCells as Record<string, unknown>)) {
      const entry = parseCellEntry(value);
      if (entry) parsed[key] = entry;
    }
    cells = Object.keys(parsed).length > 0 ? parsed : null;
  }

  return {
    deliveryDate,
    coveragePct: asNumber(o.coverage_pct),
    nInside: asInt(o.n_inside),
    nScorable,
    cellsScored: asInt(o.cells_scored),
    forecastSource: typeof o.forecast_source === "string" ? o.forecast_source : null,
    cells,
  };
}

export function parseCoverageJsonl(text: string): CoverageDailyRecord[] {
  const records: CoverageDailyRecord[] = [];
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const parsed = parseCoverageDailyRecord(JSON.parse(trimmed) as unknown);
      if (parsed) records.push(parsed);
    } catch {
      // skip malformed lines
    }
  }
  records.sort((a, b) => a.deliveryDate.localeCompare(b.deliveryDate));
  return records;
}
