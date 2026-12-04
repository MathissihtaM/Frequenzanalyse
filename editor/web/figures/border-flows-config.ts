/** Display + metric preferences for the Europe border-flows map. */

export const BFM_SHOW_FLOWS_KEY = "bfm-show-flows";
export const BFM_SHOW_CENTER_BARS_KEY = "bfm-show-center-bars";
export const BFM_METRIC_ID_KEY = "bfm-metric-id";
export const BFM_METRIC_VERSION_KEY = "bfm-metric-selection-version";
export const BFM_METRIC_PALETTE_KEY = "bfm-metric-palette";

export const BFM_SETTINGS_CHANGED_EVENT = "bfm-settings-changed";

export const BFM_DEFAULT_METRIC_ID = "market.priceDa";
export const BFM_DEFAULT_PALETTE = "blues" as const;

export type BfmPaletteId = "viridis" | "ylorrd" | "blues" | "greens";

const PALETTE_IDS: BfmPaletteId[] = ["blues", "viridis", "ylorrd", "greens"];

/** Palette choices for map settings (blues first = default). */
export const BFM_PALETTE_OPTIONS: { id: BfmPaletteId; label: string }[] = [
  { id: "blues", label: "Blau" },
  { id: "viridis", label: "Viridis" },
  { id: "ylorrd", label: "Gelb–Rot" },
  { id: "greens", label: "Grün" },
];

export type BorderFlowsDisplaySettings = {
  showFlows: boolean;
  showCenterBars: boolean;
};

export type BorderFlowsMetricSettings = {
  metricId: string;
  palette: BfmPaletteId;
};

export type BorderFlowsSettings = BorderFlowsDisplaySettings & BorderFlowsMetricSettings;

export const BFM_DEFAULT_SETTINGS: BorderFlowsSettings = {
  showFlows: true,
  showCenterBars: false,
  metricId: BFM_DEFAULT_METRIC_ID,
  palette: BFM_DEFAULT_PALETTE,
};

function readBool(key: string, fallback: boolean): boolean {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (raw === "0" || raw === "false") return false;
    if (raw === "1" || raw === "true") return true;
  } catch {
    /* ignore */
  }
  return fallback;
}

function writeBool(key: string, value: boolean): void {
  try {
    localStorage.setItem(key, value ? "1" : "0");
  } catch {
    /* ignore */
  }
}

export function readBorderFlowsSettings(): BorderFlowsSettings {
  if (typeof window === "undefined") return { ...BFM_DEFAULT_SETTINGS };
  try {
    // Older settings may contain a wind metric saved by the previous settings
    // panel. Start the new direct selector with the day-ahead price once.
    const metricId = localStorage.getItem(BFM_METRIC_VERSION_KEY) === "2"
      ? localStorage.getItem(BFM_METRIC_ID_KEY)?.trim() || BFM_DEFAULT_METRIC_ID
      : BFM_DEFAULT_METRIC_ID;
    const paletteRaw = localStorage.getItem(BFM_METRIC_PALETTE_KEY)?.trim();
    const palette = PALETTE_IDS.includes(paletteRaw as BfmPaletteId)
      ? (paletteRaw as BfmPaletteId)
      : BFM_DEFAULT_PALETTE;
    return {
      showFlows: readBool(BFM_SHOW_FLOWS_KEY, true),
      showCenterBars: readBool(BFM_SHOW_CENTER_BARS_KEY, false),
      metricId,
      palette,
    };
  } catch {
    return { ...BFM_DEFAULT_SETTINGS };
  }
}

export function writeBorderFlowsSettings(settings: BorderFlowsSettings): void {
  writeBool(BFM_SHOW_FLOWS_KEY, settings.showFlows);
  writeBool(BFM_SHOW_CENTER_BARS_KEY, settings.showCenterBars);
  try {
    localStorage.setItem(BFM_METRIC_ID_KEY, settings.metricId);
    localStorage.setItem(BFM_METRIC_VERSION_KEY, "2");
    localStorage.setItem(BFM_METRIC_PALETTE_KEY, settings.palette);
  } catch {
    /* ignore */
  }
}

export type BorderFlowsSettingsPreview = BorderFlowsSettings;
