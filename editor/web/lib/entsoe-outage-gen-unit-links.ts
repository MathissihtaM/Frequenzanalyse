/**
 * Manuelle Zuordnung A80 „Unavailability of Generation Units“ (`production_resource_name`)
 * zu Einträgen im ENTSO-E-Per-Plant-Index (`generation/per_plant/_index.json`).
 *
 * Hintergrund: In den Ausfall-Meldungen ist `production_resource_id` oft die **Generation-Unit-EIC**;
 * der Ist-Erzeugungs-Index listet **Kraftwerks-/Aggregat-EICs** mit anderen Namenskonventionen.
 * Wo weder EIC noch bidirektionales Namens-Matching greifen, verknüpfen wir hier explizit.
 *
 * Keys müssen exakt dem String `production_resource_name` im Blob entsprechen.
 */

export type OutageGenUnitIndexLink = {
  /** Exakte `plant_name`-Werte aus dem Per-Plant-Index (Vergleich mit `.trim()`). */
  plantNames?: readonly string[];
  /** Per-Plant-EICs aus dem Index, wenn der Meldungsname mehrdeutig wäre (z. B. „Maschine 1“). */
  plantEics?: readonly string[];
};

export const OUTAGE_GENERATION_UNIT_INDEX_LINKS: Record<string, OutageGenUnitIndexLink> = {
  "GKW Hannover (GKH)": {
    plantEics: ["11WD2HANN5C---1X", "11WD2HANN5C---2V"],
  },
  "GuD Ludwigshafen Mitte": {
    plantNames: ["HKW Mitte GUD"],
  },
  "HAMBORN-KW": {
    plantNames: ["HAMBORN-4", "HAMBORN-5"],
  },
  "HKW Lichterfelde": {
    plantNames: ["Lichterfelde GUD"],
  },
  "HKW Merkenich": {
    plantNames: ["GuD-Anlage-HKW-Merkenich"],
  },
  "HKW Niehl": {
    plantNames: ["DT HKW-Niehl-2", "GT HKW-Niehl-2", "HKW-Niehl-3"],
  },
  "Huckingen (HKM)": {
    plantNames: ["Huckingen A", "Huckingen B"],
  },
  "KW Mehrum (KWM)": {
    plantNames: ["Block 3"],
  },
  "KW Silz": {
    plantEics: ["11WD2SIM10001585", "11WD2SIM2000159W"],
  },
  "KMW_GENERATION": {
    plantNames: ["KMW_KW2DT", "KMW_KW2GT", "KMW_KW3"],
  },
  "Kraftwerk Walheim": {
    plantNames: ["Kraftwerk Wahlheim GT D"],
  },
  "Kraftwerk Wilhelmshaven": {
    // Index-Eintrag enthält oft ein trailing space im `plant_name`; Vergleich über `.trim()`.
    plantNames: ["DEWHV______1_____"],
  },
  "PSW-ROENK-KW": {
    plantNames: ["Koepchenwerk"],
  },
  "Rheinhafen-Dampfkraftwerk Karlsruhe": {
    plantNames: ["RDK 8"],
  },
  "RUHRORT-KW": {
    plantNames: ["RUHRORT-4"],
  },
  "Schluchsee": {
    plantNames: ["Wehr", "Kraftwerk Wehr", "Witznau", "Kraftwerk Witznau"],
  },
  "Schluchseewerk AG": {
    plantNames: ["Wehr", "Kraftwerk Wehr", "Witznau", "Kraftwerk Witznau", "Säckingen", "Kraftwerk Säckingen"],
  },
  "Vorarlberger Illwerke AG": {
    plantNames: [
      "Kopswerk 2 M1",
      "Kopswerk 2 M2",
      "Kopswerk 2 M3",
      "Obervermuntwerk 2 M1",
      "Obervermuntwerk 2 M2",
      "Rodund 2",
    ],
  },
};
