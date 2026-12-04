/** English labels for power grid map layers and groups. */
export const LAYER_LABELS_EN: Record<string, string> = {
  lines_hv_plus: "Line (≥380 kV)",
  lines_hv: "Line (110–380 kV)",
  lines_hvdc: "HVDC line",
  lines_mv_high: "Line (110–220 kV)",
  lines_mv: "Line (50–110 kV)",
  gen_xlarge: "Generator (≥100 MW)",
  gen_wind_farm: "Wind farm cluster",
  gen_solar_farm: "Solar farm cluster",
  gen_large: "Generator (10–100 MW)",
  gen_medium: "Generator (1–10 MW)",
  gen_small: "Generator (100 kW–1 MW)",
  gen_offshore: "Generator (offshore wind)",
  substations: "Substation",
  converters: "Converter",
  transformers: "Transformer",
  tyndp2024_fill: "TYNDP 2024 (area / corridor)",
  tyndp2024_line: "TYNDP 2024 (route)",
  tyndp2024_point: "TYNDP 2024 (point)",
  netzausbau_trassen_solid: "Grid expansion (BBPlG/EnLAG, solid)",
  netzausbau_trassen_dash: "Grid expansion (BBPlG/EnLAG, dashed)",
  netzausbau_offshore: "Grid expansion (offshore link)",
  netzausbau_nvp: "Grid expansion (grid connection point)",
};

export const LAYER_GROUP_TITLES_EN: Record<string, string> = {
  Leitungen: "Lines",
  Erzeuger: "Generators",
  Netzinfrastruktur: "Grid infrastructure",
};

export const THEMATIC_PRESET_EN: Record<string, { name: string; description: string }> = {
  "wind-power": {
    name: "Wind by installed capacity",
    description: "Hexbin: sum of gross capacity per cell (logarithmic)",
  },
  "wind-hub-height": {
    name: "Wind by hub height",
    description: "Hexbin: mean hub height per cell",
  },
  "wind-year": {
    name: "Wind by commissioning year",
    description: "Colour by year of commissioning",
  },
  "pv-power": {
    name: "PV by gross capacity",
    description: "Hexbin: sum of installed capacity per cell (linear)",
  },
  "pv-year": {
    name: "PV by commissioning year",
    description: "Colour by year of commissioning",
  },
  "wind-manufacturer": {
    name: "Wind turbine manufacturers",
    description: "Enercon, Nordex, Siemens/Gamesa, Vestas, Senvion and GE in distinct colours",
  },
  "operator-prokon": {
    name: "Generation plants of Prokon",
    description: "All Prokon plants from the Marktstammdatenregister — wind, solar and more",
  },
};

/** English labels for built-in maps under /maps (non-template). */
export const MAPS_BUILTIN_EN: Record<string, string> = {
  redispatch: "Redispatch map",
};
