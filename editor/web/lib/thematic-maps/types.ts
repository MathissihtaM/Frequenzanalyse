/** MaStR energy types supported by thematic maps. */
export type MastrEnergyType =
  | "all"
  | "pv"
  | "wind"
  | "biomass"
  | "hydro"
  | "combustion"
  | "storage"
  | "gsgk"
  | "nuclear";

export const MASTR_ENERGY_TYPES: MastrEnergyType[] = [
  "pv",
  "wind",
  "biomass",
  "hydro",
  "combustion",
  "storage",
  "gsgk",
  "nuclear",
];

export const MASTR_ENERGY_TYPE_LABELS: Record<MastrEnergyType, string> = {
  all: "Alle Erzeugungsarten",
  pv: "Photovoltaik",
  wind: "Wind",
  biomass: "Biomasse",
  hydro: "Wasserkraft",
  combustion: "Verbrennung",
  storage: "Stromspeicher",
  gsgk: "Geothermie / GSGK",
  nuclear: "Kernkraft",
};

export type ThematicConstraintOperator =
  | "="
  | "!="
  | ">"
  | ">="
  | "<"
  | "<="
  | "between"
  | "in"
  | "contains"
  | "is_set"
  | "is_empty";

export type ThematicConstraint = {
  field: string;
  operator: ThematicConstraintOperator;
  value?: number | string | number[] | string[];
};

export type FilterGroup = {
  logic: "and";
  constraints: ThematicConstraint[];
};

export type VizScale = "linear" | "log";

/** Eine Farbstufe: ab diesem Datenwert gilt die Farbe (Stufen dazwischen interpoliert). */
export type VizColorStop = {
  value: number;
  color: string;
};

export type VizChannel = {
  field: string;
  scale: VizScale;
  palette?: string;
  /** @deprecated Zwei Endfarben — nutze `colorStops`. */
  colors?: string[];
  /** Farbstufen (niedrig → hoch); mindestens 2 Einträge. */
  colorStops?: VizColorStop[];
  min?: number;
  max?: number;
};

export type MissingDataMode = "hide" | "default";

export type VizDisplayMode = "points" | "hexbin";

/** Hexbin: Mittelwert, Median oder Summe pro Zelle. */
export type HexbinAggregate = "mean" | "median" | "sum";

/** Wind: Anzeige nach MaStR-Lage (888=Land, 889=See). */
export type WindLocationScope = "land" | "sea" | "both";

/** Eine Kategorie für kategoriale Farbgebung (z. B. ein Hersteller). */
export type CategoryColorEntry = {
  /** Anzeigename */
  label: string;
  /** Werte, die dieser Kategorie zugeordnet werden (als Strings oder Zahlen). */
  match: (string | number)[];
  color: string;
};

/** Kategoriale Farbgebung nach einem Feld (z. B. Hersteller). */
export type CategoryColorConfig = {
  field: string;
  categories: CategoryColorEntry[];
  otherColor: string;
  otherLabel?: string;
};

/** Betreiber- oder Netzbetreiber-Filter (Firestore-Bridge). */
export type OperatorFilterConfig = {
  kind: "betreiber" | "netzbetreiber";
  query: string;
  label?: string;
  /** Laufzeitquelle: Firestore-Overlay (legacy) oder PMTiles all-in-one. */
  source?: "firestore" | "pmtiles-all";
};

export type ThematicMapConfig = {
  energyType: MastrEnergyType;
  filterGroups: FilterGroup[];
  color?: VizChannel;
  size?: VizChannel;
  /** Kategoriale Farbgebung (Vorrang vor `color`). */
  categoryColor?: CategoryColorConfig;
  /** @deprecated Nur noch für Migration alter Karten; neue Karten nutzen filterGroups. */
  operatorFilter?: OperatorFilterConfig;
  /** Punkte (Standard) oder Hexbin-Aggregation über Gitterzellen. */
  displayMode?: VizDisplayMode;
  /** Nur bei displayMode hexbin: Mittelwert (Ø) oder Summe (Σ). */
  hexbinAggregate?: HexbinAggregate;
  /** Hex-Zellenradius in Bildschirm-Pixel (nur hexbin). */
  hexRadiusPx?: number;
  /** Multiplikator für Standard-Punktgröße (nur Farbe, keine Größen-Kanal). */
  pointScale?: number;
  /** Nur Wind: Land, See oder beides anzeigen. */
  windLocationScope?: WindLocationScope;
  missingData: MissingDataMode;
  title?: string;
};

export type SavedThematicMap = ThematicMapConfig & {
  id: string;
  name: string;
  shared: boolean;
  ownerUid?: string;
  savedAt: string;
};

export type MapsSidebarPrefs = {
  order: string[];
  updatedAt: string;
};

export type ThematicMapPreset = ThematicMapConfig & {
  slug: string;
  name: string;
  description?: string;
};
