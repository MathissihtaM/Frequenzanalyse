type Point = { x: number; y: number };

/** One combined hit test per frame, never while dragging or zooming. */
export function createPowerMapHover({ isMoving, hasFeature, setCursor,
  schedule = requestAnimationFrame, cancel = cancelAnimationFrame,
}: {
  isMoving(): boolean;
  hasFeature(point: Point): boolean;
  setCursor(cursor: "" | "pointer"): void;
  schedule?(callback: FrameRequestCallback): number;
  cancel?(id: number): void;
}) {
  let point: Point | null = null;
  let frame: number | null = null;
  const clear = () => {
    if (frame !== null) cancel(frame);
    frame = null;
    point = null;
    setCursor("");
  };
  const move = (next: Point) => {
    if (isMoving()) { clear(); return; }
    point = { x: next.x, y: next.y };
    if (frame !== null) return;
    frame = schedule(() => {
      frame = null;
      if (!point || isMoving()) { clear(); return; }
      setCursor(hasFeature(point) ? "pointer" : "");
    });
  };
  return { move, clear };
}
