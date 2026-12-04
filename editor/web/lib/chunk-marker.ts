/** Chunk-Version-Marker — erzwingt neuen Webpack-Chunk-Hash beim Build. */
export const POWER_GRID_MAP_VERSION = "2026-solar-sf-expand-c";
// Module-level side effect: verhindert Tree-Shaking dieses Moduls
if (typeof window !== "undefined") {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (window as any).__pgmv = POWER_GRID_MAP_VERSION;
}
