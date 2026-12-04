/**
 * Erkennt Datenlücken und Ausreißer in Energiezeitreihen.
 *
 * Zwei Erkennungsmechanismen:
 *  1. Zeitliche Lücken   — konsekutive Datenpunkte mit ungewöhnlich großem Abstand
 *  2. Wert-Anomalien     — Punkte, die stark vom lokalen Median ihrer Nachbarn abweichen
 *                          (z. B. Last-Einbruch 60 GW → 0 GW durch fehlende Messwerte)
 */

export type AnomalyCluster = {
  /** Unix-Timestamp des ersten betroffenen Punkts (ms). */
  fromMs: number;
  /** Unix-Timestamp des letzten betroffenen Punkts (ms). */
  toMs: number;
  kind: "spike" | "gap";
  /** Schlechtestes Verhältnis: Wert / lokaler Median (spike) oder Lückenlänge in Stunden (gap). */
  severity: number;
};

export type DataGapReport = {
  clusters: AnomalyCluster[];
  /** True, wenn mindestens ein Cluster gefunden wurde. */
  hasAnomalies: boolean;
};

// ── Hilfsfunktionen ───────────────────────────────────────────────────────────

/** Berechnet den Median eines sortierten oder unsortierten Arrays. */
function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]!
    : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/**
 * Lokaler Median um Index `i` — nutzt `halfWindow` Nachbarn auf jeder Seite,
 * schließt den Punkt selbst aus.
 */
function localMedian(values: number[], i: number, halfWindow: number): number {
  const start = Math.max(0, i - halfWindow);
  const end = Math.min(values.length - 1, i + halfWindow);
  const neighbors: number[] = [];
  for (let j = start; j <= end; j++) {
    if (j !== i) neighbors.push(values[j]!);
  }
  return median(neighbors);
}

// ── Spike-Erkennung ───────────────────────────────────────────────────────────

/**
 * Erkennt Punkte, die unrealistisch weit vom lokalen Kontext abweichen.
 *
 * Bedingungen für einen Verdachts-Punkt:
 *  – lokalerMedian > MEANINGFUL_FLOOR (Zeitreihe ist an dieser Stelle nicht trivial null)
 *  – Wert liegt unter (1 - SPIKE_DROP_RATIO) * lokalerMedian
 *    (Standard: Punkt ist um mehr als 70 % tiefer als die Umgebung)
 *
 * Das verhindert Fehlalarme bei:
 *  – Solarstrom nachts (local median ≈ 0 → MEANINGFUL_FLOOR schlägt an)
 *  – negativen Preisen (Wert kann auch unter Median sein, ohne Lücke zu sein)
 */
const SPIKE_HALF_WINDOW = 8;   // ±8 Punkte als Kontext-Fenster
const SPIKE_DROP_RATIO = 0.70; // 70 % Einbruch relativ zum lokalen Median
const MEANINGFUL_FLOOR = 5;    // lokaler Median muss > 5 sein (Einheit der Zeitreihe)
const MAX_SPIKE_CLUSTER_LEN = 6; // längere "Anomalie-Cluster" = echter Betriebsbereich, kein Artefakt

function detectSpikes(
  timestamps: number[],
  values: number[],
): AnomalyCluster[] {
  if (values.length < 3) return [];

  const anomalyIndices: number[] = [];
  for (let i = 0; i < values.length; i++) {
    const v = values[i]!;
    const lm = localMedian(values, i, SPIKE_HALF_WINDOW);
    if (lm <= MEANINGFUL_FLOOR) continue;
    // Einbruch nach unten — typisch für fehlende/interpolierte Datenpunkte
    if (v < lm * (1 - SPIKE_DROP_RATIO)) {
      anomalyIndices.push(i);
    }
  }

  // Konsekutive Indizes zu Clustern zusammenfassen
  const clusters: AnomalyCluster[] = [];
  let i = 0;
  while (i < anomalyIndices.length) {
    const clusterStart = i;
    while (
      i + 1 < anomalyIndices.length &&
      anomalyIndices[i + 1]! === anomalyIndices[i]! + 1
    ) {
      i++;
    }
    const clusterLen = i - clusterStart + 1;
    if (clusterLen <= MAX_SPIKE_CLUSTER_LEN) {
      const idxFirst = anomalyIndices[clusterStart]!;
      const idxLast = anomalyIndices[i]!;
      const worstIdx = anomalyIndices
        .slice(clusterStart, i + 1)
        .reduce((best, idx) => {
          const lm = localMedian(values, idx, SPIKE_HALF_WINDOW);
          const ratio = lm > 0 ? values[idx]! / lm : 1;
          const bestLm = localMedian(values, best, SPIKE_HALF_WINDOW);
          const bestRatio = bestLm > 0 ? values[best]! / bestLm : 1;
          return ratio < bestRatio ? idx : best;
        });
      const lm = localMedian(values, worstIdx, SPIKE_HALF_WINDOW);
      const severity = lm > 0 ? values[worstIdx]! / lm : 1;
      clusters.push({
        fromMs: timestamps[idxFirst]!,
        toMs: timestamps[idxLast]!,
        kind: "spike",
        severity,
      });
    }
    i++;
  }
  return clusters;
}

// ── Zeitliche Lücken ─────────────────────────────────────────────────────────

/**
 * Erkennt ungewöhnlich große Abstände zwischen Datenpunkten.
 * Ein Abstand gilt als Lücke, wenn er > GAP_FACTOR × Median-Abstand ist.
 */
const GAP_FACTOR = 4; // 4× typisches Intervall = fehlende Datenpunkte

function detectTemporalGaps(timestamps: number[]): AnomalyCluster[] {
  if (timestamps.length < 2) return [];

  const diffs = timestamps
    .slice(1)
    .map((t, i) => t - timestamps[i]!);

  const medianDiff = median(diffs);
  if (medianDiff <= 0) return [];

  const threshold = medianDiff * GAP_FACTOR;
  const clusters: AnomalyCluster[] = [];

  for (let i = 0; i < diffs.length; i++) {
    const diff = diffs[i]!;
    if (diff > threshold) {
      clusters.push({
        fromMs: timestamps[i]!,
        toMs: timestamps[i + 1]!,
        kind: "gap",
        severity: diff / 3_600_000, // Lückenlänge in Stunden
      });
    }
  }
  return clusters;
}

// ── Öffentliche API ──────────────────────────────────────────────────────────

/**
 * Analysiert eine Zeitreihe auf Datenlücken und Ausreißer.
 *
 * @param rows     Datenpunkte, sortiert nach `t`.
 * @param dataKeys Schlüssel der zu prüfenden Wertspalten.
 *
 * Gibt `null` zurück, wenn zu wenige Punkte für eine Analyse vorhanden sind.
 */
export function detectDataGaps(
  rows: Array<{ t: number } & Record<string, number | undefined>>,
  dataKeys: string[],
): DataGapReport | null {
  if (rows.length < 10) return null;

  const timestamps = rows.map((r) => r.t);
  const allClusters: AnomalyCluster[] = [];

  // Zeitlücken (unabhängig von der Wertspalte)
  allClusters.push(...detectTemporalGaps(timestamps));

  // Wert-Anomalien pro Datenserie
  for (const key of dataKeys) {
    const values = rows.map((r) => {
      const v = r[key];
      return typeof v === "number" && isFinite(v) ? v : 0;
    });
    allClusters.push(...detectSpikes(timestamps, values));
  }

  // Duplikate entfernen: Cluster an gleicher Position deduplizieren
  const seen = new Set<string>();
  const deduped = allClusters.filter((c) => {
    const key = `${c.kind}:${c.fromMs}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  // Nach Zeitpunkt sortieren
  deduped.sort((a, b) => a.fromMs - b.fromMs);

  return { clusters: deduped, hasAnomalies: deduped.length > 0 };
}
