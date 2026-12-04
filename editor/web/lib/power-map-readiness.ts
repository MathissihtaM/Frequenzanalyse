export type PowerMapReadinessMap = {
  getSource(id: string): unknown;
  isSourceLoaded(id: string): boolean;
  on(type: "render", listener: () => void): unknown;
  off(type: "render", listener: () => void): unknown;
  triggerRepaint(): unknown;
};

export type PowerMapReadinessOptions = {
  isCurrent: () => boolean;
  hasPowerError: () => boolean;
  onReady: () => void;
  fallbackMs?: number;
};

/** Reveal rendered primary power data without waiting for unrelated map sources. */
export function waitForPowerSourceRender(
  map: PowerMapReadinessMap,
  {
    isCurrent,
    hasPowerError,
    onReady,
    fallbackMs = 6_000,
  }: PowerMapReadinessOptions,
): () => void {
  let disposed = false;
  let fallbackId: ReturnType<typeof setTimeout> | undefined;

  const cleanup = () => {
    if (disposed) return;
    disposed = true;
    map.off("render", onRender);
    if (fallbackId !== undefined) {
      clearTimeout(fallbackId);
      fallbackId = undefined;
    }
  };

  const finish = () => {
    if (disposed) return;
    if (!isCurrent()) {
      cleanup();
      return;
    }
    cleanup();
    onReady();
  };

  const onRender = () => {
    if (disposed) return;
    if (!isCurrent()) {
      cleanup();
      return;
    }
    if (hasPowerError()) return;
    if (!map.getSource("power") || !map.isSourceLoaded("power")) return;
    finish();
  };

  map.on("render", onRender);
  // The fallback reveals the map even on failure; the caller retains its error UI.
  fallbackId = setTimeout(finish, fallbackMs);
  if (isCurrent()) map.triggerRepaint();
  else cleanup();
  return cleanup;
}
