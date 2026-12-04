import type {
  FilterGroup,
  MastrEnergyType,
  OperatorFilterConfig,
  ThematicConstraint,
  ThematicMapConfig,
} from "@/lib/thematic-maps/types";

/** Config helpers without UI copy; saved-map normalization uses them on every route. */
export const ALL_ENERGY_TYPE = "all" as const;

export const OPERATOR_FILTER_FIELDS = new Set([
  "betreiberName",
  "netzbetreiberName",
  "regelzone",
]);

export function isAllEnergyType(energyType: MastrEnergyType): boolean {
  return energyType === ALL_ENERGY_TYPE;
}

/** Für Viz-Defaults / Hexbin-Skalen, wenn Erzeugungsart = Alle. */
export function vizEnergyType(
  energyType: MastrEnergyType,
): Exclude<MastrEnergyType, typeof ALL_ENERGY_TYPE> {
  return energyType === ALL_ENERGY_TYPE ? "pv" : energyType;
}

export function usesAllPmtiles(energyType: MastrEnergyType): boolean {
  return energyType === ALL_ENERGY_TYPE;
}

export function constraintUsesOperatorField(c: ThematicConstraint): boolean {
  return OPERATOR_FILTER_FIELDS.has(c.field);
}

export function hasOperatorConstraints(config: ThematicMapConfig): boolean {
  return config.filterGroups.some((g) => g.constraints.some(constraintUsesOperatorField));
}

/** Legacy operatorFilter oder Betreiber-/Netzbetreiber-Bedingung aus filterGroups. */
export function deriveOperatorFilter(config: ThematicMapConfig): OperatorFilterConfig | undefined {
  if (config.operatorFilter?.query?.trim()) {
    return config.operatorFilter;
  }

  for (const group of config.filterGroups) {
    for (const c of group.constraints) {
      const value = String(c.value ?? "").trim();
      if (!value || !["contains", "="].includes(c.operator)) continue;

      if (c.field === "betreiberName") {
        return { kind: "betreiber", query: value, label: value };
      }
      if (c.field === "netzbetreiberName" || c.field === "regelzone") {
        return { kind: "netzbetreiber", query: value, label: value };
      }
    }
  }
  return undefined;
}

export function operatorFilterToConstraint(op: OperatorFilterConfig): ThematicConstraint {
  if (op.kind === "netzbetreiber") {
    return { field: "netzbetreiberName", operator: "contains", value: op.query };
  }
  return { field: "betreiberName", operator: "contains", value: op.query };
}

export function mergeOperatorFilterIntoGroups(
  filterGroups: FilterGroup[],
  operatorFilter?: OperatorFilterConfig,
): FilterGroup[] {
  if (!operatorFilter?.query?.trim()) return filterGroups;

  const hasOperatorConstraint = filterGroups.some((g) =>
    g.constraints.some((c) => constraintUsesOperatorField(c)),
  );
  if (hasOperatorConstraint) return filterGroups;

  const constraint = operatorFilterToConstraint(operatorFilter);
  const groups = filterGroups.length
    ? filterGroups.map((g) => ({ ...g, constraints: [...g.constraints] }))
    : [{ logic: "and" as const, constraints: [] }];
  const first = groups[0]!;
  first.constraints = [...first.constraints, constraint];
  return groups;
}

/** Alte Karten/Presets: operatorFilter → Bedingung, energyType → all. */
export function normalizeThematicMapConfig(config: ThematicMapConfig): ThematicMapConfig {
  let energyType = config.energyType;
  let filterGroups = config.filterGroups ?? [];
  const operatorFilter = config.operatorFilter;

  if (operatorFilter?.query?.trim()) {
    filterGroups = mergeOperatorFilterIntoGroups(filterGroups, operatorFilter);
    if (energyType !== ALL_ENERGY_TYPE) {
      energyType = ALL_ENERGY_TYPE;
    }
  }

  return {
    ...config,
    energyType,
    filterGroups,
    operatorFilter: undefined,
  };
}
