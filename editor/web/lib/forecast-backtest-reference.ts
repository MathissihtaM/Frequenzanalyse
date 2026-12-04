/**
 * Backtest-Referenzwerte aus der kausalen 2024-Validierung (EXP-CELL-BESTOF, v5t,
 * Test-Split Apr–Dez 2024, 275 Tage). Aggregierter GWh-Skill = 1 − Σ|Ist−Modell| /
 * Σ|Ist−ÜNB| über alle Test-Stunden der Zelle. Dient als Einordnung für die
 * Live-Tageswerte auf /forecast — kein Versprechen für einzelne Tage.
 */
export const BACKTEST_2024_GWH_SKILL: Record<string, Record<string, number>> = {
  solar: {
    "50Hertz": 0.0653,
    Amprion: 0.0491,
    TenneT: 0.1381,
    TransnetBW: 0.0239,
  },
  wind_onshore: {
    "50Hertz": 0.0575,
    Amprion: 0.0333,
    TenneT: 0.0352,
    TransnetBW: 0.0307,
  },
  wind_offshore: {
    "50Hertz": 0.0637,
    TenneT: 0.0405,
  },
};

/** Nationaler aggregierter GWh-Skill 2024 (alle Zellen, energiegewichtet). */
export const BACKTEST_2024_GWH_SKILL_NATIONAL = 0.0547;

/**
 * Nationaler GWh-Skill 2024 pro Technologie (Zellen der Technologie summiert,
 * dann 1 − Modell/ÜNB). Abgeleitet aus denselben Zellenwerten wie oben.
 */
export const BACKTEST_2024_GWH_SKILL_NATIONAL_BY_TECH: Record<string, number> = {
  solar: 0.0834,
  wind_onshore: 0.0422,
  wind_offshore: 0.0461,
};

export function backtestGwhSkill(tech: string, tsoLabel: string): number | null {
  return BACKTEST_2024_GWH_SKILL[tech]?.[tsoLabel] ?? null;
}
