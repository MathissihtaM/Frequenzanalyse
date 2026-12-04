export type PowerMapInstallAttempt = {
  isCurrent(): boolean;
  finish(): void;
};

/** Deduplicate installation work while rejecting completions from old styles. */
export function createPowerMapInstallGate() {
  let generation = 0;
  let inFlight: object | null = null;
  let disposed = false;

  return {
    begin(): PowerMapInstallAttempt | null {
      if (disposed || inFlight) return null;
      const startedIn = generation;
      const slot = {};
      inFlight = slot;
      return {
        // Completed installations remain valid until their style is replaced.
        isCurrent: () => !disposed && generation === startedIn,
        finish: () => {
          if (inFlight === slot) inFlight = null;
        },
      };
    },
    invalidate() {
      generation++;
      inFlight = null;
    },
    dispose() {
      disposed = true;
      inFlight = null;
    },
  };
}
