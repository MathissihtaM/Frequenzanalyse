import type { ThematicMapPreset } from "@/lib/thematic-maps/types";
import {
  WIND_MANUFACTURER_BRANDS,
  WIND_MANUFACTURER_OTHER_COLOR,
  WIND_MANUFACTURER_OTHER_LABEL,
} from "@/lib/thematic-maps/wind-manufacturer-brands";
import { defaultOperatorCategoryColor } from "@/lib/thematic-maps/operator-category-colors";

export const THEMATIC_MAP_PRESETS: ThematicMapPreset[] = [
  {
    slug: "wind-power",
    name: "Wind nach installierter Leistung",
    description: "Hexbin: installierte Leistung pro Fläche in kW/km² (logarithmisch)",
    energyType: "wind",
    filterGroups: [],
    windLocationScope: "both",
    displayMode: "hexbin",
    hexbinAggregate: "sum",
    hexRadiusPx: 12,
    color: {
      field: "bruttoleistungKw",
      scale: "log",
      palette: "blues",
      min: 100,
      max: 1_000_000,
      colors: ["#deebf7", "#084594"],
      colorStops: [
        { value: 100, color: "#deebf7" },
        { value: 5_000, color: "#4292c6" },
        { value: 1_000_000, color: "#084594" },
      ],
    },
    missingData: "hide",
  },
  {
    slug: "wind-hub-height",
    name: "Windkraft nach Nabenhöhe",
    description: "Windanlagen mit Farbcodierung nach Nabenhöhe in Metern",
    energyType: "wind",
    filterGroups: [],
    windLocationScope: "both",
    displayMode: "points",
    color: { field: "nabenhoehe", scale: "linear", palette: "viridis" },
    missingData: "hide",
  },
  {
    slug: "wind-year",
    name: "Windkraft nach Baujahr",
    description: "Farbcodierung nach Jahr der Inbetriebnahme",
    energyType: "wind",
    filterGroups: [],
    windLocationScope: "both",
    color: { field: "inbetriebnahme", scale: "linear", palette: "blues", min: 1995, max: 2025 },
    missingData: "hide",
  },
  {
    slug: "pv-power",
    name: "PV nach Bruttoleistung",
    description: "Hexbin: installierte PV-Leistung pro Fläche in kW/km² (logarithmisch)",
    energyType: "pv",
    filterGroups: [],
    displayMode: "hexbin",
    hexbinAggregate: "sum",
    hexRadiusPx: 16,
    color: {
      field: "bruttoleistungKw",
      scale: "linear",
      palette: "ylorrd",
      min: 10_000,
      max: 1_000_000,
      colors: ["#ffffb2", "#bd0026"],
      colorStops: [
        { value: 10_000, color: "#ffffb2" },
        { value: 1_000_000, color: "#bd0026" },
      ],
    },
    missingData: "hide",
  },
  {
    slug: "pv-year",
    name: "PV nach Baujahr",
    description: "Farbcodierung nach Jahr der Inbetriebnahme",
    energyType: "pv",
    filterGroups: [],
    color: { field: "inbetriebnahme", scale: "linear", palette: "ylorrd", min: 1990, max: 2025 },
    missingData: "hide",
  },
];

export const THEMATIC_MAP_PRESETS_EXTENDED: ThematicMapPreset[] = [
  ...THEMATIC_MAP_PRESETS,
  {
    slug: "wind-manufacturer",
    name: "Hersteller Windturbinen",
    description: "Enercon, Nordex, Siemens/Gamesa, Vestas, Senvion und GE in unterschiedlichen Farben",
    energyType: "wind",
    filterGroups: [
      {
        logic: "and",
        constraints: [
          {
            field: "hersteller",
            operator: "in",
            value: WIND_MANUFACTURER_BRANDS.flatMap((b) => b.catalogIdStrings),
          },
        ],
      },
    ],
    windLocationScope: "both",
    displayMode: "points",
    categoryColor: {
      field: "hersteller",
      categories: WIND_MANUFACTURER_BRANDS.map((b) => ({
        label: b.label,
        match: b.catalogIdStrings,
        color: b.defaultColor,
      })),
      otherColor: WIND_MANUFACTURER_OTHER_COLOR,
      otherLabel: WIND_MANUFACTURER_OTHER_LABEL,
    },
    missingData: "default",
  },
  {
    slug: "operator-prokon",
    name: "Erzeugungsanlagen von Prokon",
    description: "Prokon-Erzeugungsanlagen aus dem MaStR — Wind, Solar und weitere Typen",
    energyType: "all",
    filterGroups: [
      {
        logic: "and",
        constraints: [{ field: "betreiberName", operator: "contains", value: "Prokon" }],
      },
    ],
    displayMode: "points",
    categoryColor: defaultOperatorCategoryColor(),
    missingData: "default",
  },
];

export function getPresetBySlug(slug: string): ThematicMapPreset | undefined {
  return THEMATIC_MAP_PRESETS_EXTENDED.find((p) => p.slug === slug);
}
