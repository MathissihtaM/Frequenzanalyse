import type {
  BriefingCellExtreme,
  BriefingListEntry,
  BriefingTodayBlock,
  BriefingYesterdayBlock,
  MorningBriefing,
} from "@/lib/briefing/types";

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function asNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function asBool(value: unknown): boolean | null {
  if (value === true) return true;
  if (value === false) return false;
  return null;
}

function normalizeCellExtreme(raw: unknown): BriefingCellExtreme {
  const o = asRecord(raw);
  return {
    cellKey: asString(o?.cell_key),
    skillPct: asNumber(o?.skill_pct),
  };
}

function normalizeNational(raw: unknown) {
  const o = asRecord(raw);
  if (!o) {
    return {
      maeModelMw: null,
      maeDaMw: null,
      skillPct: null,
      nHours: null,
    };
  }
  return {
    maeModelMw: asNumber(o.mae_model_mw),
    maeDaMw: asNumber(o.mae_da_mw),
    skillPct: asNumber(o.skill_pct),
    nHours: asNumber(o.n_hours),
  };
}

function normalizeYesterday(raw: unknown): BriefingYesterdayBlock {
  const o = asRecord(raw);
  if (!o) {
    return {
      status: "ausstehend",
      date: "—",
      available: false,
      topCells: [],
      flopCells: [],
    };
  }
  return {
    status: asString(o.status) ?? "ausstehend",
    date: asString(o.date) ?? "—",
    available: o.available === true,
    message: asString(o.message) ?? undefined,
    trafficLight: asString(o.traffic_light),
    zonalAsOfPct: asNumber(o.zonal_asof_pct),
    zonalMeanSkillPct: asNumber(o.zonal_mean_skill_pct),
    national: normalizeNational(o.national),
    topCells: (Array.isArray(o.top_cells) ? o.top_cells : []).map(normalizeCellExtreme),
    flopCells: (Array.isArray(o.flop_cells) ? o.flop_cells : []).map(normalizeCellExtreme),
  };
}

function normalizeToday(raw: unknown): BriefingTodayBlock {
  const o = asRecord(raw);
  if (!o) {
    return {
      status: "ausstehend",
      date: "—",
      available: false,
    };
  }
  const receiptRaw = asRecord(o.receipt);
  return {
    status: asString(o.status) ?? "ausstehend",
    date: asString(o.date) ?? "—",
    available: o.available === true,
    message: asString(o.message) ?? undefined,
    causalOk: asBool(o.causal_ok),
    sanityFires: asNumber(o.sanity_fires),
    p50Gwh: asNumber(o.p50_gwh),
    peakHourUtc: asNumber(o.peak_hour_utc),
    peakP50Mw: asNumber(o.peak_p50_mw),
    peakP10Mw: asNumber(o.peak_p10_mw),
    peakP90Mw: asNumber(o.peak_p90_mw),
    peakBandMw: asNumber(o.peak_band_mw),
    daGwh: asNumber(o.da_gwh),
    deltaVsDaPct: asNumber(o.delta_vs_da_pct),
    receipt: receiptRaw
      ? {
          action: asString(receiptRaw.action),
          daFallbackHours: asNumber(receiptRaw.da_fallback_hours),
          nDegradedHours: asNumber(receiptRaw.n_degraded_hours),
        }
      : null,
  };
}

export function normalizeBriefing(raw: unknown, fallbackDate?: string): MorningBriefing | null {
  const o = asRecord(raw);
  if (!o) return null;

  const targetDate = asString(o.target_date) ?? fallbackDate;
  if (!targetDate) return null;

  const ampelRaw = asRecord(o.ampel);

  return {
    schemaVersion: asString(o.schema_version),
    targetDate,
    generatedAtUtc: asString(o.generated_at_utc),
    ampel: {
      trafficLight: asString(ampelRaw?.traffic_light),
      line: asString(ampelRaw?.line),
    },
    gestern: normalizeYesterday(o.gestern),
    heute: normalizeToday(o.heute),
    pendingBlocks: asNumber(o.pending_blocks),
  };
}

export function toListEntry(briefing: MorningBriefing): BriefingListEntry {
  return {
    date: briefing.targetDate,
    trafficLight: briefing.ampel.trafficLight,
    ampelLine: briefing.ampel.line,
    pendingBlocks: briefing.pendingBlocks,
  };
}
