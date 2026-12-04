export type ChartZoomAction = "in" | "out" | "reset";

/** Same continuous wheel response for every 2D drawing engine. */
export function chartWheelZoomFactor(deltaY: number): number {
  return Math.exp(Math.max(-1, Math.min(1, deltaY * 0.005)));
}
