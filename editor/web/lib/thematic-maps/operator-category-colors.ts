import { GENERATION_GROUP_COLORS, getPsrColor } from "@/lib/generation-source-colors";
import { MASTR_ENERGY_TYPE_LABELS, type CategoryColorConfig } from "@/lib/thematic-maps/types";

/** MaStR energy types in the canonical PSR colours (docs/GENERATION_SOURCE_COLORS.md). */
const OPERATOR_ENERGY_COLORS: Record<string, string> = {
  wind: getPsrColor("B19"),
  pv: getPsrColor("B16"),
  biomass: getPsrColor("B01"),
  hydro: getPsrColor("B12"),
  combustion: GENERATION_GROUP_COLORS.fossil,
  storage: getPsrColor("B10"),
  gsgk: getPsrColor("B20"),
  nuclear: getPsrColor("B14"),
};

export function defaultOperatorCategoryColor(): CategoryColorConfig {
  return {
    field: "energy_type",
    categories: Object.entries(OPERATOR_ENERGY_COLORS).map(([energyType, color]) => ({
      label: MASTR_ENERGY_TYPE_LABELS[energyType as keyof typeof MASTR_ENERGY_TYPE_LABELS] ?? energyType,
      match: [energyType],
      color,
    })),
    otherColor: "#cbd5e1",
    otherLabel: "Sonstige",
  };
}
