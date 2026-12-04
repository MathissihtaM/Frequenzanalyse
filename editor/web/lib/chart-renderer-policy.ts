/** Choose from the full dataset so zooming never changes the renderer or controls. */
export const WEBGL_SCATTER_MIN_POINTS = 50_000;

export function scatterRenderer(pointCount: number): "canvas" | "webgl" {
  return pointCount >= WEBGL_SCATTER_MIN_POINTS ? "webgl" : "canvas";
}
