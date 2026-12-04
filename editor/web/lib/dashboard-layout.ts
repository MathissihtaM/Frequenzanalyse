import { DEFAULT_OVERVIEW_BLOCKS, OVERVIEW_BLOCKS, type OverviewBlockId } from "@/lib/dashboard-overview";

/** Grid widths in twelfths: ⅓, ½, ⅔, full. */
export type GridWidth = 4 | 6 | 8 | 12;
export const GRID_WIDTHS: readonly GridWidth[] = [4, 6, 8, 12];

/** `ov:<block>` for an overview card, `w:<widget id>` for a personal widget. */
export type LayoutItem = { ref: string; w: GridWidth };

export const OVERVIEW_DEFAULT_WIDTH: Record<OverviewBlockId, GridWidth> = {
  price: 6,
  mix: 6,
  demand: 6,
  ramps: 6,
  forecastCheck: 6,
  borderLeaders: 6,
  negativePrices: 6,
  pumping: 6,
  loadTrade: 6,
  week: 12,
  tomorrow: 12,
  neighbors: 12,
};
export const WIDGET_DEFAULT_WIDTH: GridWidth = 6;

export const overviewRef = (id: OverviewBlockId) => `ov:${id}`;
export const widgetRef = (id: string) => `w:${id}`;

export function overviewIdOf(ref: string): OverviewBlockId | null {
  const id = ref.startsWith("ov:") ? ref.slice(3) : "";
  return (OVERVIEW_BLOCKS as readonly string[]).includes(id) ? (id as OverviewBlockId) : null;
}
export function widgetIdOf(ref: string): string | null {
  return ref.startsWith("w:") ? ref.slice(2) : null;
}

/** Valid stored layout, or undefined when the field is missing or malformed. */
export function parseLayout(raw: unknown): LayoutItem[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: LayoutItem[] = [];
  const seen = new Set<string>();
  for (const v of raw) {
    if (!v || typeof v !== "object") continue;
    const { ref, w } = v as { ref?: unknown; w?: unknown };
    if (typeof ref !== "string" || seen.has(ref)) continue;
    if (!overviewIdOf(ref) && !widgetIdOf(ref)) continue;
    seen.add(ref);
    out.push({ ref, w: (GRID_WIDTHS as readonly number[]).includes(Number(w)) ? (Number(w) as GridWidth) : WIDGET_DEFAULT_WIDTH });
  }
  return out;
}

export function defaultLayout(widgetIds: readonly string[], overview: readonly OverviewBlockId[] = DEFAULT_OVERVIEW_BLOCKS): LayoutItem[] {
  return [
    ...overview.map((id) => ({ ref: overviewRef(id), w: OVERVIEW_DEFAULT_WIDTH[id] })),
    ...widgetIds.map((id) => ({ ref: widgetRef(id), w: WIDGET_DEFAULT_WIDTH })),
  ];
}

/**
 * Layout to render: drops entries whose widget no longer exists and appends widgets that
 * were added elsewhere (e.g. on the live site, which does not know this field).
 */
export function resolveLayout(
  stored: readonly LayoutItem[] | undefined,
  widgetIds: readonly string[],
  overview?: readonly OverviewBlockId[],
): LayoutItem[] {
  if (!stored) return defaultLayout(widgetIds, overview);
  const ids = new Set(widgetIds);
  const kept = stored.filter((it) => overviewIdOf(it.ref) || ids.has(widgetIdOf(it.ref) ?? ""));
  const present = new Set(kept.map((it) => it.ref));
  const missing = widgetIds.filter((id) => !present.has(widgetRef(id))).map((id) => ({ ref: widgetRef(id), w: WIDGET_DEFAULT_WIDTH }));
  return [...kept, ...missing];
}

export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return [...list];
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item!);
  return next;
}
